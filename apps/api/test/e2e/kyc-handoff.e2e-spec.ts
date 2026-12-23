/**
 * KYC: the Fayda number (FAN) format, a full verification needs the card back and three face
 * photos, and the computer → phone handoff that takes those photos.
 */
import { MemoryObjectStorage, OBJECT_STORAGE } from '../../src/modules/files/infrastructure/object-storage';
import { samplePng, sha256 } from '../fixtures/files';
import { idem } from '../helpers/ekub';
import {
  bearer,
  createTestApp,
  registerUser,
  RegisteredUser,
  resetRateLimits,
  TestApp,
  waitFor,
} from '../helpers/test-app';

let t: TestApp;
let storage: MemoryObjectStorage;

beforeAll(async () => {
  t = await createTestApp();
  storage = t.app.get(OBJECT_STORAGE);
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

const api = (p: string) => `/api/v1${p}`;
const KEY = 'x-handoff-key';

async function adult(): Promise<RegisteredUser> {
  const u = await registerUser(t);
  await t.prisma.userProfile.create({
    data: { userId: u.userId, givenName: 'Hana', fatherName: 'Tesfaye', dateOfBirth: new Date('1991-03-03') },
  });
  return u;
}

/** Upload one distinct image as the user, wait for its clean scan. */
async function upload(u: RegisteredUser, label: string): Promise<string> {
  const body = samplePng({ text: `${label}-${Math.random()}` });
  const intent = await t.http
    .post(api('/files/upload-intents'))
    .set(bearer(u.accessToken))
    .send({ purpose: 'KYC_DOCUMENT', contentType: 'image/png', sizeBytes: body.length, sha256: sha256(body) })
    .expect(201);
  await storage.putPresigned(intent.body.uploadUrl, body, 'image/png');
  await t.http
    .post(api(`/files/${intent.body.fileId}/finalize`))
    .set(bearer(u.accessToken))
    .expect(202);
  await clean(intent.body.fileId);
  return intent.body.fileId;
}

async function clean(fileId: string) {
  await waitFor(async () => {
    const f = await t.prisma.fileObject.findUniqueOrThrow({ where: { id: fileId } });
    return f.scanStatus === 'PENDING' ? null : f;
  });
}

describe('KYC requirements', () => {
  it('the FAN must be 16 digits; L2 needs the card back and all three face photos', async () => {
    const u = await adult();
    const front = await upload(u, 'front');
    const bad = await t.http
      .post(api('/users/me/verification'))
      .set(bearer(u.accessToken))
      .set(idem())
      .send({
        targetLevel: 'L2_VERIFIED',
        documents: [{ type: 'FAYDA_NATIONAL_ID', fileId: front, documentNumber: '1234 5678' }],
      })
      .expect(400);
    expect(bad.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'FAN_FORMAT' })]),
    );

    const selfie = await upload(u, 'selfie');
    const missing = await t.http
      .post(api('/users/me/verification'))
      .set(bearer(u.accessToken))
      .set(idem())
      .send({
        targetLevel: 'L2_VERIFIED',
        documents: [
          { type: 'FAYDA_NATIONAL_ID', fileId: front, documentNumber: '1234 5678 9012 3456' },
          { type: 'SELFIE', fileId: selfie },
        ],
      })
      .expect(400);
    expect(missing.body.missing).toEqual(expect.arrayContaining(['ID_BACK', 'SELFIE_LEFT', 'SELFIE_RIGHT']));
    expect(missing.body.missing).not.toContain('SELFIE');
  });
});

describe('KYC computer → phone handoff', () => {
  it('one phone connects, takes every photo, and the computer submits with them', async () => {
    const u = await adult();
    const started = await t.http
      .post(api('/kyc/handoffs'))
      .set(bearer(u.accessToken))
      .set(idem())
      .expect(201);
    expect(started.body).toMatchObject({ status: 'WAITING' });
    expect(started.body.missing).toEqual(['ID_FRONT', 'SELFIE', 'SELFIE_LEFT', 'SELFIE_RIGHT']);
    const row = await t.prisma.kycHandoff.findUniqueOrThrow({ where: { id: started.body.id } });
    expect(row.tokenHash).not.toContain(started.body.token);

    // The phone needs no sign-in, only the code; a second phone is refused.
    const phone = await t.http
      .post(api('/kyc/handoffs/connect'))
      .send({ token: started.body.token })
      .expect(200);
    expect(phone.body.status).toBe('CONNECTED');
    const deviceKey = phone.body.deviceKey as string;
    const second = await t.http
      .post(api('/kyc/handoffs/connect'))
      .send({ token: started.body.token })
      .expect(409);
    expect(second.body.code).toBe('HANDOFF_IN_USE');

    // A wrong device key looks like a missing handoff.
    await t.http
      .post(api(`/kyc/handoffs/${started.body.id}/complete`))
      .set(KEY, 'x'.repeat(43))
      .expect(404);

    const id = started.body.id as string;
    const take = async (type: string) => {
      const body = samplePng({ text: `${type}-${Math.random()}` });
      const intent = await t.http
        .post(api(`/kyc/handoffs/${id}/upload-intents`))
        .set(KEY, deviceKey)
        .send({ type, contentType: 'image/png', sizeBytes: body.length, sha256: sha256(body) })
        .expect(201);
      await storage.putPresigned(intent.body.uploadUrl, body, 'image/png');
      const res = await t.http
        .post(api(`/kyc/handoffs/${id}/photos`))
        .set(KEY, deviceKey)
        .send({ type, fileId: intent.body.fileId })
        .expect(200);
      await clean(intent.body.fileId);
      return res.body;
    };
    await take('FAYDA_NATIONAL_ID');
    const early = await t.http
      .post(api(`/kyc/handoffs/${id}/complete`))
      .set(KEY, deviceKey)
      .expect(400);
    expect(early.body.missing).toEqual(['ID_BACK', 'SELFIE', 'SELFIE_LEFT', 'SELFIE_RIGHT']);
    await take('ID_BACK');
    await take('SELFIE');
    await take('SELFIE_LEFT');
    const last = await take('SELFIE_RIGHT');
    expect(last.missing).toEqual([]);
    await t.http
      .post(api(`/kyc/handoffs/${id}/complete`))
      .set(KEY, deviceKey)
      .expect(200);

    // The computer sees the photos and submits with the FAN typed there.
    const seen = await t.http
      .get(api(`/kyc/handoffs/${id}`))
      .set(bearer(u.accessToken))
      .expect(200);
    expect(seen.body.status).toBe('COMPLETED');
    const files = seen.body.files as Record<string, string>;
    const submitted = await t.http
      .post(api('/users/me/verification'))
      .set(bearer(u.accessToken))
      .set(idem())
      .send({
        targetLevel: 'L2_VERIFIED',
        documents: [
          { type: 'FAYDA_NATIONAL_ID', fileId: files.FAYDA_NATIONAL_ID, documentNumber: '1234567890123456' },
          ...['ID_BACK', 'SELFIE', 'SELFIE_LEFT', 'SELFIE_RIGHT'].map((type) => ({
            type,
            fileId: files[type],
          })),
        ],
      })
      .expect(201);
    expect(submitted.body.status).toBe('SUBMITTED');

    // A finished handoff cannot be reused, and another user cannot read it.
    await t.http
      .post(api(`/kyc/handoffs/${id}/photos`))
      .set(KEY, deviceKey)
      .send({ type: 'SELFIE', fileId: files.SELFIE })
      .expect(410);
    const other = await registerUser(t);
    await t.http
      .get(api(`/kyc/handoffs/${id}`))
      .set(bearer(other.accessToken))
      .expect(404);
    const actions = await t.prisma.auditLog.findMany({ where: { resourceId: id }, select: { action: true } });
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining(['kyc.handoff_started', 'kyc.handoff_connected', 'kyc.handoff_completed']),
    );
  });

  it('an expired or cancelled code is refused with 410; starting again cancels the old one', async () => {
    const u = await adult();
    const first = await t.http.post(api('/kyc/handoffs')).set(bearer(u.accessToken)).set(idem()).expect(201);
    await t.prisma.kycHandoff.update({
      where: { id: first.body.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const late = await t.http
      .post(api('/kyc/handoffs/connect'))
      .send({ token: first.body.token })
      .expect(410);
    expect(late.body.code).toBe('HANDOFF_NOT_AVAILABLE');

    const second = await t.http.post(api('/kyc/handoffs')).set(bearer(u.accessToken)).set(idem()).expect(201);
    const third = await t.http.post(api('/kyc/handoffs')).set(bearer(u.accessToken)).set(idem()).expect(201);
    expect((await t.prisma.kycHandoff.findUniqueOrThrow({ where: { id: second.body.id } })).status).toBe(
      'CANCELLED',
    );
    await t.http.post(api('/kyc/handoffs/connect')).send({ token: second.body.token }).expect(410);
    await t.http
      .post(api(`/kyc/handoffs/${third.body.id}/cancel`))
      .set(bearer(u.accessToken))
      .expect(200)
      .expect((r) => expect(r.body.status).toBe('CANCELLED'));
    await t.http.post(api('/kyc/handoffs/connect')).send({ token: third.body.token }).expect(410);
  });
});
