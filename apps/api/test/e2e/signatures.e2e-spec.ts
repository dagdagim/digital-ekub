/**
 * Signing an Ekub agreement: drawn signature + SMS code → confirmed membership and a sealed PDF
 * that the signer and the organisers can download.
 */
import { createHash } from 'node:crypto';
import { SignaturesService } from '../../src/modules/ekub/application/signatures.service';
import { MemoryObjectStorage, OBJECT_STORAGE } from '../../src/modules/files/infrastructure/object-storage';
import { sampleJpeg, samplePng, sha256 } from '../fixtures/files';
import {
  accept,
  codeInvite,
  confirm,
  createGroup,
  getGroup,
  idem,
  submit,
  verifiedUser,
} from '../helpers/ekub';
import {
  bearer,
  createTestApp,
  otpFromSink,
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
  await t.prisma.systemConfig.deleteMany({ where: { key: 'agreements.signature_required' } });
});

const api = (p: string) => `/api/v1${p}`;

async function drawnSignature(u: RegisteredUser): Promise<string> {
  const body = samplePng({ text: `signature-${Math.random()}` });
  const intent = await t.http
    .post(api('/files/upload-intents'))
    .set(bearer(u.accessToken))
    .send({ purpose: 'SIGNATURE', contentType: 'image/png', sizeBytes: body.length, sha256: sha256(body) })
    .expect(201);
  await storage.putPresigned(intent.body.uploadUrl, body, 'image/png');
  await t.http
    .post(api(`/files/${intent.body.fileId}/finalize`))
    .set(bearer(u.accessToken))
    .expect(202);
  await waitFor(async () => {
    const f = await t.prisma.fileObject.findUniqueOrThrow({ where: { id: intent.body.fileId } });
    return f.scanStatus === 'PENDING' ? null : f;
  });
  return intent.body.fileId;
}

/** An organiser's group with one member who joined and has not confirmed yet. */
async function joined() {
  const organizer = await verifiedUser(t);
  const g = await createGroup(t, organizer);
  await submit(t, g);
  const member = await verifiedUser(t);
  // An Amharic name exercises the Ethiopic font in the PDF.
  await t.prisma.userProfile.update({
    where: { userId: member.userId },
    data: { givenName: 'መሰረት', fatherName: 'ታደሰ' },
  });
  const code = await codeInvite(t, g);
  const res = await accept(t, member, { code }, g.hash);
  expect(res.status).toBe(201);
  return { g, organizer, member };
}

async function smsCode(u: RegisteredUser, groupId: string) {
  const started = Date.now();
  const challenge = await t.http
    .post(api(`/ekubs/${groupId}/members/me/signature-code`))
    .set(bearer(u.accessToken))
    .expect(200);
  return {
    challengeId: challenge.body.challengeId as string,
    code: await otpFromSink(t, u.phone.e164, started),
  };
}

describe('agreement signatures', () => {
  it('draw + SMS code confirms the member and makes a sealed PDF for the signer and organiser', async () => {
    const { g, organizer, member } = await joined();
    // Signatures are PNG only.
    const jpeg = sampleJpeg();
    await t.http
      .post(api('/files/upload-intents'))
      .set(bearer(member.accessToken))
      .send({ purpose: 'SIGNATURE', contentType: 'image/jpeg', sizeBytes: jpeg.length, sha256: sha256(jpeg) })
      .expect(400);
    const signatureFileId = await drawnSignature(member);
    const { challengeId, code } = await smsCode(member, g.id);

    // A wrong code is refused and nothing is signed.
    const wrong = code === '000000' ? '111111' : '000000';
    await t.http
      .post(api(`/ekubs/${g.id}/members/me/sign`))
      .set(bearer(member.accessToken))
      .set(idem())
      .send({ agreementHash: g.hash, signatureFileId, challengeId, code: wrong })
      .expect((r) => expect(r.body.code).toBe('OTP_INVALID'));
    expect(await t.prisma.agreementSignature.count({ where: { groupId: g.id } })).toBe(0);

    const signed = await t.http
      .post(api(`/ekubs/${g.id}/members/me/sign`))
      .set(bearer(member.accessToken))
      .set(idem())
      .send({ agreementHash: g.hash, signatureFileId, challengeId, code })
      .expect(200);
    expect(signed.body).toMatchObject({
      signerName: 'መሰረት ታደሰ',
      agreementHash: g.hash,
      provider: 'INTERNAL',
      documentReady: true,
    });
    expect((await getGroup(t, member, g.id)).myMembership.status).toBe('CONFIRMED');

    // The same code cannot be used twice.
    await t.http
      .post(api(`/ekubs/${g.id}/members/me/sign`))
      .set(bearer(member.accessToken))
      .set(idem())
      .send({ agreementHash: g.hash, signatureFileId, challengeId, code })
      .expect((r) => expect(r.body.code).toBe('OTP_INVALID'));

    // The stored PDF matches its recorded hash and seal; time, device and IP hash are kept.
    const row = await t.prisma.agreementSignature.findUniqueOrThrow({ where: { id: signed.body.id } });
    expect(row.ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.providerReference).toMatch(/^INT1-[0-9a-f]{64}$/);
    const file = await t.prisma.fileObject.findUniqueOrThrow({ where: { id: row.documentFileId! } });
    expect(file).toMatchObject({
      purpose: 'SIGNED_AGREEMENT',
      contentType: 'application/pdf',
      scanStatus: 'CLEAN',
    });
    const pdf = await storage.read('private', file.objectKey, 5 * 1024 * 1024);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(createHash('sha256').update(pdf).digest('hex')).toBe(row.documentSha256);
    expect(await t.app.get(SignaturesService).verifySeal(row)).toBe(true);
    expect(await t.app.get(SignaturesService).verifySeal({ ...row, documentSha256: '0'.repeat(64) })).toBe(
      false,
    );

    // The signer and the organiser can download it; anyone else cannot.
    await t.http
      .get(api(`/ekubs/${g.id}/signatures/${row.id}/document-url`))
      .set(bearer(member.accessToken))
      .expect(200);
    const list = await t.http
      .get(api(`/ekubs/${g.id}/signatures`))
      .set(bearer(organizer.accessToken))
      .expect(200);
    expect(list.body.map((s: { id: string }) => s.id)).toEqual([row.id]);
    await t.http
      .get(api(`/ekubs/${g.id}/signatures/${row.id}/document-url`))
      .set(bearer(organizer.accessToken))
      .expect(200);
    const stranger = await registerUser(t);
    await t.http
      .get(api(`/ekubs/${g.id}/signatures/${row.id}/document-url`))
      .set(bearer(stranger.accessToken))
      .expect(404);

    const actions = await t.prisma.auditLog.findMany({
      where: { resourceId: row.id },
      select: { action: true },
    });
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining(['agreement.signed', 'agreement.document_downloaded']),
    );
    await waitFor(async () =>
      (await t.prisma.notification.count({
        where: { userId: member.userId, templateKey: 'AGREEMENT_SIGNED_COPY' },
      })) > 0 &&
      (await t.prisma.notification.count({
        where: { userId: organizer.userId, templateKey: 'AGREEMENT_SIGNED_BY_MEMBER' },
      })) > 0
        ? true
        : null,
    );
  });

  it('when the admin requires signatures, plain "I agree" is refused and signing still works', async () => {
    await t.prisma.systemConfig.create({ data: { key: 'agreements.signature_required', value: true } });
    const { g, member } = await joined();
    // Joining by invite does not confirm the member: they still have to sign.
    expect((await getGroup(t, member, g.id)).myMembership.status).toBe('PENDING_CONFIRMATION');
    const plain = await confirm(t, member, g.id, g.hash);
    expect(plain.status).toBe(422);
    expect(plain.body.code).toBe('SIGNATURE_REQUIRED');

    const signatureFileId = await drawnSignature(member);
    const { challengeId, code } = await smsCode(member, g.id);
    // A stale agreement fingerprint is refused before the code is used, so the code still works.
    await t.http
      .post(api(`/ekubs/${g.id}/members/me/sign`))
      .set(bearer(member.accessToken))
      .set(idem())
      .send({ agreementHash: 'a'.repeat(64), signatureFileId, challengeId, code })
      .expect(422)
      .expect((r) => expect(r.body.code).toBe('AGREEMENT_HASH_MISMATCH'));
    // Someone else's signature image cannot be used.
    const other = await verifiedUser(t);
    const othersFile = await drawnSignature(other);
    await t.http
      .post(api(`/ekubs/${g.id}/members/me/sign`))
      .set(bearer(member.accessToken))
      .set(idem())
      .send({ agreementHash: g.hash, signatureFileId: othersFile, challengeId, code })
      .expect((r) => expect(r.body.code).toBe('FILE_NOT_READY'));
    await t.http
      .post(api(`/ekubs/${g.id}/members/me/sign`))
      .set(bearer(member.accessToken))
      .set(idem())
      .send({ agreementHash: g.hash, signatureFileId, challengeId, code })
      .expect(200);
    expect((await getGroup(t, member, g.id)).myMembership.status).toBe('CONFIRMED');
  });
});
