import { generateKeyPairSync, createVerify } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AppConfigService } from '../../../config/config.service';
import { FcmPushSender } from './push-sender';
import { HttpSmsSender } from './sms-sender';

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

const config = (values: Record<string, unknown>) =>
  ({ get: (k: string) => ({ SECRETS_DIR: dir, ...values })[k] }) as unknown as AppConfigService;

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
