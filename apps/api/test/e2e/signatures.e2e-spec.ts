/**
 * Signing an Ekub agreement: drawn signature + SMS code → confirmed membership and a sealed PDF
 * that the signer and the organisers can download.
 */
import { createHash, randomUUID as randomUuid } from 'node:crypto';
import { FieldCipher } from '../../src/common/security/field-cipher';
import { SignaturesService } from '../../src/modules/ekub/application/signatures.service';
import { documentAad } from '../../src/modules/kyc/application/kyc.service';
import { MemoryObjectStorage, OBJECT_STORAGE } from '../../src/modules/files/infrastructure/object-storage';
import { realJpeg, sampleJpeg, samplePng, sha256 } from '../fixtures/files';
import { standardAgreement } from '../../src/modules/ekub/domain/standard-agreement';
import {
  accept,
  addisDate,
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
  createStaff,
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
  // Some tests turn signing on; later suites share the database and expect it off (global setup).
  await signingRequired(false);
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
  await signingRequired(false);
});

async function signingRequired(on: boolean) {
  await t.prisma.systemConfig.upsert({
    where: { key: 'agreements.signature_required' },
    create: { key: 'agreements.signature_required', value: on },
    update: { value: on },
  });
}

const api = (p: string) => `/api/v1${p}`;

async function drawnSignature(u: RegisteredUser): Promise<string> {
  return uploaded(u, samplePng({ text: `signature-${Math.random()}` }), 'image/png', 'SIGNATURE');
}

async function uploaded(
  u: RegisteredUser,
  body: Buffer,
  contentType: string,
  purpose: string,
): Promise<string> {
  const intent = await t.http
    .post(api('/files/upload-intents'))
    .set(bearer(u.accessToken))
    .send({ purpose, contentType, sizeBytes: body.length, sha256: sha256(body) })
    .expect(201);
  await storage.putPresigned(intent.body.uploadUrl, body, contentType);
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
      // No approved ID check with a face photo: the card says so instead.
      facePhoto: false,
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

  it('the signed copy shows the face photo of the approved live check, beside the signature', async () => {
    const { g, member } = await joined();
    // An approved full check: an older one with turned photos, and a newer one with the live check.
    const older = await uploaded(member, realJpeg({ exif: 'older' }), 'image/jpeg', 'KYC_DOCUMENT');
    const liveSelfie = await uploaded(member, realJpeg({ exif: 'live' }), 'image/jpeg', 'KYC_DOCUMENT');
    const approved = (fileId: string, decidedAt: Date) =>
      t.prisma.identityVerification.create({
        data: {
          userId: member.userId,
          targetLevel: 'L2_VERIFIED',
          status: 'APPROVED',
          submittedAt: decidedAt,
          decidedAt,
          documents: { create: [{ type: 'SELFIE', fileId }] },
        },
      });
    const live = await approved(liveSelfie, new Date(Date.now() - 86_400_000));
    await approved(older, new Date());
    await t.prisma.livenessCheck.create({
      data: {
        userId: member.userId,
        moves: ['BLINK', 'TURN_LEFT', 'SMILE', 'LOOK_UP'],
        expiresAt: new Date(),
        usedAt: new Date(),
        verificationId: live.id,
      },
    });

    const signatureFileId = await drawnSignature(member);
    const { challengeId, code } = await smsCode(member, g.id);
    const signed = await t.http
      .post(api(`/ekubs/${g.id}/members/me/sign`))
      .set(bearer(member.accessToken))
      .set(idem())
      .send({ agreementHash: g.hash, signatureFileId, challengeId, code })
      .expect(200);
    expect(signed.body).toMatchObject({ facePhoto: true, documentReady: true });

    // The live check's selfie wins over the newer one without it; it is decrypted into the PDF.
    const row = await t.prisma.agreementSignature.findUniqueOrThrow({ where: { id: signed.body.id } });
    expect(row.faceFileId).toBe(liveSelfie);
    const file = await t.prisma.fileObject.findUniqueOrThrow({ where: { id: row.documentFileId! } });
    const pdf = (await storage.read('private', file.objectKey, 5 * 1024 * 1024)).toString('latin1');
    expect(pdf).toContain('/DCTDecode'); // the JPEG face photo
    expect(pdf).toContain('/FlateDecode'); // the PNG signature
  });

  it('when the admin requires signatures, plain "I agree" is refused and signing still works', async () => {
    await signingRequired(true);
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
  it('the organizer has to sign too: plain "I agree" is refused for them when signing is required', async () => {
    await signingRequired(true);
    const organizer = await verifiedUser(t);
    const g = await createGroup(t, organizer);
    await submit(t, g);
    const plain = await confirm(t, organizer, g.id, g.hash);
    expect(plain.status).toBe(422);
    expect(plain.body.code).toBe('SIGNATURE_REQUIRED');
    const signatureFileId = await drawnSignature(organizer);
    const { challengeId, code } = await smsCode(organizer, g.id);
    await t.http
      .post(api(`/ekubs/${g.id}/members/me/sign`))
      .set(bearer(organizer.accessToken))
      .set(idem())
      .send({ agreementHash: g.hash, signatureFileId, challengeId, code })
      .expect(200);
    expect((await getGroup(t, organizer, g.id)).myMembership.status).toBe('CONFIRMED');
  });

  it('the signed copy names the approved ID with its number hidden, and staff can download it', async () => {
    const { g, member } = await joined();
    const idPhoto = await uploaded(member, realJpeg({ exif: 'kebele' }), 'image/jpeg', 'KYC_DOCUMENT');
    const cipher = t.app.get(FieldCipher);
    await t.prisma.identityVerification.create({
      data: {
        userId: member.userId,
        targetLevel: 'L1_BASIC',
        status: 'APPROVED',
        submittedAt: new Date(),
        decidedAt: new Date(),
        documents: {
          create: [
            {
              type: 'KEBELE_ID',
              fileId: idPhoto,
              documentNumberEnc: cipher.encrypt('AA 123 4567', documentAad(member.userId)),
            },
          ],
        },
      },
    });

    const signatureFileId = await drawnSignature(member);
    const { challengeId, code } = await smsCode(member, g.id);
    const signed = await t.http
      .post(api(`/ekubs/${g.id}/members/me/sign`))
      .set(bearer(member.accessToken))
      .set(idem())
      .send({ agreementHash: g.hash, signatureFileId, challengeId, code })
      .expect(200);
    expect(signed.body.idDocumentType).toBe('KEBELE_ID');
    const row = await t.prisma.agreementSignature.findUniqueOrThrow({ where: { id: signed.body.id } });
    // Only the last four are kept; the full number stays in the encrypted ID check.
    expect(row).toMatchObject({ idDocumentType: 'KEBELE_ID', idNumberMasked: '•••••4567' });

    // Staff who can read groups see every signed copy and can download it; the download is audited.
    const staff = await createStaff(t, 'SUPPORT_AGENT');
    const list = await t.http
      .get(api(`/admin/groups/${g.id}/signatures`))
      .set(bearer(staff.accessToken))
      .expect(200);
    expect(list.body).toEqual([expect.objectContaining({ id: row.id, idDocumentType: 'KEBELE_ID' })]);
    const link = await t.http
      .get(api(`/admin/groups/${g.id}/signatures/${row.id}/document-url`))
      .set(bearer(staff.accessToken))
      .expect(200);
    expect(link.body.url).toBeTruthy();
    // A signature from another Ekub is not found under this one.
    await t.http
      .get(api(`/admin/groups/${randomUuid()}/signatures/${row.id}/document-url`))
      .set(bearer(staff.accessToken))
      .expect(404);
    const audit = await t.prisma.auditLog.findFirst({
      where: {
        actorId: staff.userId,
        action: 'file.view_url_issued',
        reason: `agreement_signature:${row.id}`,
      },
    });
    expect(audit).not.toBeNull();
    // Customers cannot use the staff routes.
    await t.http
      .get(api(`/admin/groups/${g.id}/signatures`))
      .set(bearer(member.accessToken))
      .expect((r) => expect([401, 403]).toContain(r.status));
  });
});

describe('signing and the payout order', () => {
  /** Draw, get the SMS code, sign: the way the web site and the app do it. */
  async function signNow(u: RegisteredUser, groupId: string, hash: string) {
    const signatureFileId = await drawnSignature(u);
    // Signing twice in one test: move past the 60-second wait between SMS codes.
    await t.prisma.otpChallenge.updateMany({
      where: { phoneE164: u.phone.e164 },
      data: { createdAt: new Date(Date.now() - 120_000) },
    });
    const { challengeId, code } = await smsCode(u, groupId);
    return t.http
      .post(api(`/ekubs/${groupId}/members/me/sign`))
      .set(bearer(u.accessToken))
      .set(idem())
      .send({ agreementHash: hash, signatureFileId, challengeId, code });
  }

  /** A 2-member daily Ekub whose organizer sets the order, both members in. */
  async function dailyPair(method = 'ORGANIZER_MANAGED') {
    await signingRequired(true);
    const organizer = await verifiedUser(t);
    const rules = {
      contributionAmount: '10000.00',
      frequency: 'DAILY',
      maxMembers: 2,
      startDate: addisDate(3),
      deadline: { offsetDays: 0, localTime: '18:00' },
      gracePeriodHours: 0,
      payoutOffsetDays: 1,
      defaultAfterDays: 2,
      payoutAllocationMethod: method,
    };
    const g = await createGroup(t, organizer, { rules });
    await submit(t, g);
    const member = await verifiedUser(t);
    const code = await codeInvite(t, g);
    expect((await accept(t, member, { code }, g.hash)).status).toBe(201);
    return { g, organizer, member };
  }

  const view = (u: RegisteredUser, id: string) => getGroup(t, u, id);

  it('a refresh after signing never asks again, and the organizer moves on to Activate', async () => {
    const { g, organizer, member } = await dailyPair();
    // Everyone is in: nobody left to invite.
    expect((await view(organizer, g.id)).allowedActions).not.toContain('INVITE');

    expect((await signNow(member, g.id, g.hash)).status).toBe(200);
    expect((await signNow(organizer, g.id, g.hash)).status).toBe(200);
    for (const u of [member, organizer]) {
      const again = await view(u, g.id); // the refresh
      expect(again.myMembership.status).toBe('CONFIRMED');
      expect(again.allowedActions).not.toContain('CONFIRM');
    }

    // Setting the order for the first time keeps both signatures.
    const members = (
      await t.http
        .get(api(`/ekubs/${g.id}/members`))
        .set(bearer(organizer.accessToken))
        .expect(200)
    ).body as Array<{ membershipId: string; role: string }>;
    const [first, second] = [
      members.find((m) => m.role === 'ORGANIZER')!,
      members.find((m) => m.role !== 'ORGANIZER')!,
    ];
    await t.http
      .post(api(`/ekubs/${g.id}/positions`))
      .set(bearer(organizer.accessToken))
      .send({
        assignments: [
          { membershipId: second.membershipId, position: 1 },
          { membershipId: first.membershipId, position: 2 },
        ],
      })
      .expect(200);
    for (const u of [member, organizer]) expect((await view(u, g.id)).myMembership.status).toBe('CONFIRMED');
    const ready = await view(organizer, g.id);
    expect(ready.status).toBe('READY');
    expect(ready.allowedActions).toContain('ACTIVATE');
    expect(ready.allowedActions).not.toContain('INVITE');

    // Saving the same order again changes nothing anyone agreed to.
    await t.http
      .post(api(`/ekubs/${g.id}/positions`))
      .set(bearer(organizer.accessToken))
      .send({
        assignments: [
          { membershipId: second.membershipId, position: 1 },
          { membershipId: first.membershipId, position: 2 },
        ],
      })
      .expect(200);
    expect((await view(member, g.id)).myMembership.status).toBe('CONFIRMED');

    // Swapping the rounds moves both: each confirms the new place, without drawing again.
    await t.http
      .post(api(`/ekubs/${g.id}/positions`))
      .set(bearer(organizer.accessToken))
      .send({
        assignments: [
          { membershipId: first.membershipId, position: 1 },
          { membershipId: second.membershipId, position: 2 },
        ],
      })
      .expect(200);
    expect((await view(member, g.id)).allowedActions).toContain('CONFIRM');
    expect((await confirm(t, member, g.id, g.hash)).status).toBe(200);
    // Signing again (the old way back in) confirms too, instead of leaving them stuck.
    expect((await signNow(organizer, g.id, g.hash)).status).toBe(200);
    for (const u of [member, organizer]) expect((await view(u, g.id)).myMembership.status).toBe('CONFIRMED');
    expect(await t.prisma.agreementSignature.count({ where: { groupId: g.id } })).toBe(2);

    const activated = await t.http
      .post(api(`/ekubs/${g.id}/activate`))
      .set(bearer(organizer.accessToken))
      .set(idem());
    expect(activated.status).toBe(200);
    expect((await view(member, g.id)).status).toBe('ACTIVE');
  });

  it('a joining-order Ekub places members as they join: no order to set, nothing to sign twice', async () => {
    const { g, organizer, member } = await dailyPair('PREDETERMINED_ROTATION');
    await signNow(member, g.id, g.hash).then((r) => expect(r.status).toBe(200));
    await signNow(organizer, g.id, g.hash).then((r) => expect(r.status).toBe(200));
    const ready = await view(organizer, g.id);
    expect(ready.status).toBe('READY');
    expect(ready.allowedActions).not.toContain('ASSIGN_POSITIONS');
    expect(ready.allowedActions).toContain('ACTIVATE');
    // Even the old "set by joining date" call keeps the signatures.
    await t.http
      .post(api(`/ekubs/${g.id}/positions`))
      .set(bearer(organizer.accessToken))
      .send({ order: 'JOIN_ORDER' })
      .expect(200);
    expect((await view(member, g.id)).myMembership.status).toBe('CONFIRMED');
  });

  it('confirming without signing still needs a signature of these rules', async () => {
    const { g, member } = await dailyPair();
    expect((await confirm(t, member, g.id, g.hash)).body.code).toBe('SIGNATURE_REQUIRED');
  });

  it('an agreement left as the form wrote it comes in every language', async () => {
    const organizer = await verifiedUser(t);
    const spec = {
      maxMembers: 3,
      contributionAmount: 100000n,
      frequency: 'WEEKLY' as const,
      deadlineOffsetDays: 2,
      deadlineLocalTime: '18:00',
      lateFeeType: 'NONE' as const,
      lateFeeAmount: null,
      lateFeeBasisPoints: null,
    };
    const g = await createGroup(t, organizer, {
      rules: { agreement: { locale: 'om', text: standardAgreement(spec, 'om') } },
    });
    expect(g.body.rules.agreement).toMatchObject({
      locale: 'om',
      translations: { en: standardAgreement(spec, 'en'), am: standardAgreement(spec, 'am') },
    });
    // The organizer's own words are shown as written.
    const own = await createGroup(t, organizer);
    expect(own.body.rules.agreement.translations).toBeNull();
  });
});
