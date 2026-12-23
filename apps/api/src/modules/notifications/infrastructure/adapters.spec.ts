import { generateKeyPairSync, createVerify } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AppConfig } from '../../../config/config.schema';
import { AppConfigService } from '../../../config/config.service';
import { FcmPushSender } from './push-sender';
import { HttpSmsSender, SmshubSmsSender, toNationalMsisdn } from './sms-sender';

const dir = mkdtempSync(join(tmpdir(), 'ekub-adapters-'));
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
writeFileSync(join(dir, 'sms-key'), 'test-key-not-a-secret\n');
writeFileSync(
  join(dir, 'fcm.json'),
  JSON.stringify({
    client_email: 'push@test-project.iam.gserviceaccount.com',
    private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    token_uri: 'https://oauth.test/token',
  }),
);

// The real service, so secrets resolve exactly as in production (file, or inline on Vercel).
const config = (values: Record<string, unknown>) =>
  new AppConfigService({ SECRETS_DIR: dir, ...values } as unknown as AppConfig);

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('HttpSmsSender', () => {
  const cfg = config({
    SMS_GATEWAY_URL: 'https://sms.test/send',
    SMS_GATEWAY_API_KEY_FILE: 'sms-key',
    SMS_SENDER_ID: 'DigitalEkub',
  });

  it('posts the message with the key from the secrets file', async () => {
    const fetchMock = jest.fn().mockImplementation(async () => json(200, { messageId: 'm-1' }));
    const sender = new HttpSmsSender(cfg, fetchMock as unknown as typeof fetch);
    await expect(sender.send({ to: '+251911000001', body: 'ሰላም' })).resolves.toEqual({
      providerMessageId: 'm-1',
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://sms.test/send');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer test-key-not-a-secret');
    expect(JSON.parse(init.body as string)).toEqual({
      from: 'DigitalEkub',
      to: '+251911000001',
      text: 'ሰላም',
    });
  });

  it('prefers an inline key (Vercel environment variable) over the secrets file', async () => {
    const fetchMock = jest.fn().mockImplementation(async () => json(200, { id: 'm-2' }));
    const inline = config({
      SMS_GATEWAY_URL: 'https://sms.test/send',
      SMS_GATEWAY_API_KEY_FILE: 'missing-file',
      SMS_GATEWAY_API_KEY: ' inline-test-key \n',
      SMS_SENDER_ID: 'DigitalEkub',
    });
    await new HttpSmsSender(inline, fetchMock as unknown as typeof fetch).send({
      to: '+251911000001',
      body: 'x',
    });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer inline-test-key');
  });

  it('throws on a gateway error so the job retries', async () => {
    const sender = new HttpSmsSender(
      cfg,
      jest.fn().mockImplementation(async () => json(503, {})) as unknown as typeof fetch,
    );
    await expect(sender.send({ to: '+251911000001', body: 'x' })).rejects.toThrow('SMS_GATEWAY_HTTP_503');
  });
});

describe('FcmPushSender', () => {
  const cfg = config({ FCM_PROJECT_ID: 'test-project', FCM_SERVICE_ACCOUNT_FILE: 'fcm.json' });

  it('signs a service-account JWT, caches the token and sends', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(json(200, { access_token: 'at-1', expires_in: 3600 }))
      .mockImplementation(async () => json(200, { name: 'projects/test-project/messages/1' }));
    const sender = new FcmPushSender(cfg, fetchMock as unknown as typeof fetch);
    const msg = { token: 'device-token', title: 'T', body: 'B', data: { k: 'v' } };
    await expect(sender.send(msg)).resolves.toEqual({
      ok: true,
      messageId: 'projects/test-project/messages/1',
    });
    await sender.send(msg);
    expect(fetchMock).toHaveBeenCalledTimes(3); // one token exchange for two sends

    const [tokenUrl, tokenInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(tokenUrl).toBe('https://oauth.test/token');
    const assertion = new URLSearchParams(tokenInit.body as string).get('assertion')!;
    const [h, p, sig] = assertion.split('.');
    expect(
      createVerify('RSA-SHA256').update(`${h}.${p}`).verify(publicKey, Buffer.from(sig!, 'base64url')),
    ).toBe(true);
    expect(JSON.parse(Buffer.from(p!, 'base64url').toString())).toMatchObject({
      iss: 'push@test-project.iam.gserviceaccount.com',
      aud: 'https://oauth.test/token',
    });

    const [sendUrl, sendInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(sendUrl).toBe('https://fcm.googleapis.com/v1/projects/test-project/messages:send');
    expect((sendInit.headers as Record<string, string>).authorization).toBe('Bearer at-1');
    expect(JSON.parse(sendInit.body as string).message).toMatchObject({
      token: 'device-token',
      data: { k: 'v' },
    });
  });

  it('reports an unregistered token instead of failing', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(json(200, { access_token: 'at', expires_in: 3600 }))
      .mockImplementation(async () =>
        json(404, { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }),
      );
    const sender = new FcmPushSender(cfg, fetchMock as unknown as typeof fetch);
    await expect(sender.send({ token: 'gone', title: 'T', body: 'B', data: {} })).resolves.toEqual({
      ok: false,
      reason: 'UNREGISTERED',
    });
  });

  it('throws on server errors so the job retries', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(json(200, { access_token: 'at', expires_in: 3600 }))
      .mockImplementation(async () => json(500, {}));
    const sender = new FcmPushSender(cfg, fetchMock as unknown as typeof fetch);
    await expect(sender.send({ token: 't', title: 'T', body: 'B', data: {} })).rejects.toThrow(
      'FCM_HTTP_500',
    );
  });
});

describe('SmshubSmsSender', () => {
  const cfg = config({ SMS_GATEWAY_API_KEY_FILE: 'sms-key' });

  it('posts {msisdn, text} in national form to the smshub send endpoint', async () => {
    const fetchMock = jest.fn().mockImplementation(async () => json(200, { data: { id: 'sm_1' } }));
    const sender = new SmshubSmsSender(cfg, fetchMock as unknown as typeof fetch);
    await expect(sender.send({ to: '+251911234567', body: 'ኮድ 482193' })).resolves.toEqual({
      providerMessageId: 'sm_1',
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.smshub.et/api/sms');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer test-key-not-a-secret');
    expect(JSON.parse(init.body as string)).toEqual({ msisdn: '0911234567', text: 'ኮድ 482193' });
  });

  it('throws on a refusal so the job retries, and never sends abroad', async () => {
    const refused = new SmshubSmsSender(
      cfg,
      jest.fn().mockImplementation(async () => json(401, {})) as unknown as typeof fetch,
    );
    await expect(refused.send({ to: '+251711234567', body: 'x' })).rejects.toThrow('SMS_GATEWAY_HTTP_401');
    expect(toNationalMsisdn('+251711234567')).toBe('0711234567');
    expect(() => toNationalMsisdn('+254711234567')).toThrow('SMS_RECIPIENT_NOT_ETHIOPIAN_MOBILE');
  });
});
