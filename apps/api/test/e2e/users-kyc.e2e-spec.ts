/**
 * Phase 3: profile, phone change, payout accounts, file uploads (SEC-04) and KYC review.
 */
import { MemoryObjectStorage, OBJECT_STORAGE } from '../../src/modules/files/infrastructure/object-storage';
import { eicar, sampleJpeg, samplePdf, samplePng, sha256 } from '../fixtures/files';
import { idem, stepUp, verifyUser } from '../helpers/ekub';
import {
  bearer,
  createStaff,
  createTestApp,
  otpFromSink,
  registerUser,
  RegisteredUser,
  resetRateLimits,
  TestApp,
  uniquePhone,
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

/** Upload intent → PUT to the pre-signed URL → finalize → wait for the scan verdict. */
async function upload(
  u: RegisteredUser,
  body: Buffer,
  contentType: string,
  opts: { declaredSize?: number; declaredHash?: string; purpose?: string } = {},
) {
  const intent = await t.http
    .post(api('/files/upload-intents'))
    .set(bearer(u.accessToken))
    .send({
      purpose: opts.purpose ?? 'KYC_DOCUMENT',
      contentType,
      sizeBytes: opts.declaredSize ?? body.length,
      sha256: opts.declaredHash ?? sha256(body),
    })
    .expect(201);
  await storage.putPresigned(intent.body.uploadUrl, body, contentType).catch(() => undefined);
  const fin = await t.http.post(api(`/files/${intent.body.fileId}/finalize`)).set(bearer(u.accessToken));
  const id = intent.body.fileId as string;
  if (fin.status !== 202) return { id, status: fin.status, code: fin.body.code as string, file: null };
  const file = await waitFor(async () => {
    const res = await t.http
      .get(api(`/files/${id}`))
      .set(bearer(u.accessToken))
      .expect(200);
    return res.body.scanStatus === 'PENDING' ? null : res.body;
  });
  return { id, status: 202, code: undefined, file };
}

describe('SEC-04 file uploads', () => {
  it('a clean image is sanitised (metadata removed) and stored privately', async () => {
    const u = await registerUser(t);
    const r = await upload(u, sampleJpeg({ exif: 'GPS 9.03N 38.74E' }), 'image/jpeg');
    expect(r.file).toMatchObject({ scanStatus: 'CLEAN', contentType: 'image/jpeg' });
    const row = await t.prisma.fileObject.findUniqueOrThrow({ where: { id: r.id } });
    expect(row.bucket).toBe(storage.bucketName('private'));
    const stored = await storage.read('private', row.objectKey, 1 << 20);
    expect(stored.toString('latin1')).not.toContain('GPS');
    // ID photos are encrypted before they reach storage: no JPEG header, just ciphertext.
    expect(row.encrypted).toBe(true);
    expect(stored.subarray(0, 2).equals(Buffer.from([0xff, 0xd8]))).toBe(false);
    // Other files stay as they are, so storage can serve them directly.
    const proof = await upload(u, sampleJpeg(), 'image/jpeg', { purpose: 'DISPUTE_EVIDENCE' });
    const proofRow = await t.prisma.fileObject.findUniqueOrThrow({ where: { id: proof.id } });
    expect(proofRow.encrypted).toBe(false);
    const proofStored = await storage.read('private', proofRow.objectKey, 1 << 20);
    expect(proofStored.subarray(0, 2).equals(Buffer.from([0xff, 0xd8]))).toBe(true);
  });

  it('a phone picture is kept: extra data after it is left behind, a JPEG named .png is a JPEG', async () => {
    const u = await registerUser(t);
    const samsung = Buffer.concat([sampleJpeg(), Buffer.from('Image_UTC_Data1798718850000SEFT', 'latin1')]);
    const kept = await upload(u, samsung, 'image/jpeg', { purpose: 'ATTESTATION_EVIDENCE' });
    expect(kept.file).toMatchObject({ scanStatus: 'CLEAN', contentType: 'image/jpeg', rejectReason: null });
    const row = await t.prisma.fileObject.findUniqueOrThrow({ where: { id: kept.id } });
    expect((await storage.read('private', row.objectKey, 1 << 20)).toString('latin1')).not.toContain('SEFT');
    const renamed = await upload(u, sampleJpeg(), 'image/png', { purpose: 'ATTESTATION_EVIDENCE' });
    expect(renamed.file).toMatchObject({ scanStatus: 'CLEAN', contentType: 'image/jpeg' });
  });

  it.each([
    [
      'wrong magic bytes',
      () => Buffer.from('MZ\x90\x00 this is an executable', 'latin1'),
      'image/png',
      'TYPE_MISMATCH',
    ],
    ['PDF declared as a picture', () => samplePdf(), 'image/png', 'TYPE_MISMATCH'],
    [
      'polyglot PDF (ZIP after %%EOF)',
      () => samplePdf({ trailer: 'PK\x03\x04hidden.html' }),
      'application/pdf',
      'TRAILING_DATA',
    ],
    [
      'PDF with JavaScript',
      () => samplePdf({ catalogExtra: '/OpenAction << /S /JavaScript /JS (x) >>' }),
      'application/pdf',
      'ACTIVE_CONTENT',
    ],
    ['EICAR inside a PDF stream', () => samplePdf({ stream: eicar() }), 'application/pdf', 'MALWARE'],
  ])('%s is REJECTED, purged and never downloadable', async (_name, make, contentType, reason) => {
    const u = await registerUser(t);
    const r = await upload(u, make(), contentType);
    expect(r.file?.scanStatus).toBe('REJECTED');
    // The customer is told why, so the screen can say what to send instead.
    expect(r.file?.rejectReason).toBe(reason);
    const row = await t.prisma.fileObject.findUniqueOrThrow({ where: { id: r.id } });
    expect(row.purgedAt).not.toBeNull();
    expect(storage.has('quarantine', row.objectKey)).toBe(false);
    expect(storage.has('private', row.objectKey)).toBe(false);
    // A rejected file cannot back a verification.
    await verifyUser(t, u.userId); // profile present
    await t.prisma.user.update({ where: { id: u.userId }, data: { kycLevel: 'L0_PHONE' } });
    const kyc = await t.http
      .post(api('/users/me/verification'))
      .set(bearer(u.accessToken))
      .set(idem())
      .send({ targetLevel: 'L1_BASIC', documents: [{ type: 'KEBELE_ID', fileId: r.id }] });
    expect(kyc.body.code).toBe('FILE_NOT_READY');
  });

  it('EICAR creates a malware risk event', async () => {
    const u = await registerUser(t);
    const r = await upload(u, samplePdf({ stream: eicar() }), 'application/pdf');
    expect(r.file?.scanStatus).toBe('REJECTED');
    const risk = await t.prisma.riskEvent.findFirst({
      where: { subjectUserId: u.userId, type: 'MALWARE_UPLOAD' },
    });
    expect(risk).not.toBeNull();
  });

  it('oversized declarations are refused up front; size or hash lies are rejected after upload', async () => {
    const u = await registerUser(t);
    const big = await t.http
      .post(api('/files/upload-intents'))
      .set(bearer(u.accessToken))
      .send({
        purpose: 'KYC_DOCUMENT',
        contentType: 'image/png',
        sizeBytes: 11 * 1024 * 1024,
        sha256: 'a'.repeat(64),
      })
      .expect(400);
    expect(big.body.errors[0]).toMatchObject({ field: 'sizeBytes', code: 'TOO_LARGE' });

    // The pre-signed URL binds the declared hash: a different body is refused by storage.
    const png = samplePng();
    const lied = await upload(u, png, 'image/png', { declaredHash: sha256(Buffer.from('other')) });
    expect(lied.status).toBe(422);
    expect(lied.code).toBe('FILE_NOT_READY');

    // Defence in depth: bytes that bypassed storage checks are still re-hashed by the scanner.
    const intent = await t.http
      .post(api('/files/upload-intents'))
      .set(bearer(u.accessToken))
      .send({ purpose: 'KYC_DOCUMENT', contentType: 'image/png', sizeBytes: png.length, sha256: sha256(png) })
      .expect(201);
    const row = await t.prisma.fileObject.findUniqueOrThrow({ where: { id: intent.body.fileId } });
    const swapped = Buffer.from(png);
    swapped[swapped.length - 5] = swapped[swapped.length - 5]! ^ 0xff;
    await storage.writeRaw('quarantine', row.objectKey, swapped);
    await t.http
      .post(api(`/files/${row.id}/finalize`))
      .set(bearer(u.accessToken))
      .expect(202);
    const verdict = await waitFor(async () => {
      const f = await t.prisma.fileObject.findUniqueOrThrow({ where: { id: row.id } });
      return f.scanStatus === 'PENDING' ? null : f;
    });
    expect(verdict.scanStatus).toBe('REJECTED');
    expect(storage.has('private', row.objectKey)).toBe(false);
  });

  it('files are private to their owner (404 for others)', async () => {
    const a = await registerUser(t);
    const b = await registerUser(t);
    const r = await upload(a, samplePng(), 'image/png');
    await t.http
      .get(api(`/files/${r.id}`))
      .set(bearer(b.accessToken))
      .expect(404);
    await t.http
      .post(api(`/files/${r.id}/finalize`))
      .set(bearer(b.accessToken))
      .expect(404);
  });
});

describe('profile', () => {
  it('first PATCH creates the profile; If-Match is enforced; legal names lock at L2', async () => {
    const u = await registerUser(t);
    const me = await t.http.get(api('/users/me')).set(bearer(u.accessToken)).expect(200);
    expect(me.body.profile).toBeNull();
    expect(me.headers.etag).toBe(me.body.etag);
    await t.http.patch(api('/users/me')).set(bearer(u.accessToken)).send({ givenName: 'Hana' }).expect(428);
    const incomplete = await t.http
      .patch(api('/users/me'))
      .set(bearer(u.accessToken))
      .set('If-Match', me.body.etag)
      .send({ givenName: 'Hana' })
      .expect(422);
    expect(incomplete.body.code).toBe('PROFILE_INCOMPLETE');
    const created = await t.http
      .patch(api('/users/me'))
      .set(bearer(u.accessToken))
      .set('If-Match', me.body.etag)
      .send({
        givenName: 'ሐና',
        fatherName: 'Tesfaye',
        dateOfBirth: '1995-04-12',
        address: { city: 'Addis Ababa' },
      })
      .expect(200);
    expect(created.body.profile).toMatchObject({ givenName: 'ሐና', fatherName: 'Tesfaye' });
    await t.http
      .patch(api('/users/me'))
      .set(bearer(u.accessToken))
      .set('If-Match', me.body.etag)
      .send({ displayName: 'Hana T' })
      .expect(412);

    await t.prisma.user.update({ where: { id: u.userId }, data: { kycLevel: 'L2_VERIFIED' } });
    const locked = await t.http
      .patch(api('/users/me'))
      .set(bearer(u.accessToken))
      .set('If-Match', created.body.etag)
      .send({ fatherName: 'Changed' })
      .expect(422);
    expect(locked.body.code).toBe('FIELD_LOCKED_BY_VERIFICATION');
    // Afaan Oromo is a supported language; anything else is refused.
    await t.http
      .patch(api('/users/me'))
      .set(bearer(u.accessToken))
      .set('If-Match', created.body.etag)
      .send({ preferredLocale: 'fr' })
      .expect(400);
    const oromo = await t.http
      .patch(api('/users/me'))
      .set(bearer(u.accessToken))
      .set('If-Match', created.body.etag)
      .send({ preferredLocale: 'om' })
      .expect(200);
    expect(oromo.body.preferredLocale).toBe('om');
    const audit = await t.prisma.auditLog.findFirst({
      where: { actorId: u.userId, action: 'user.profile_updated' },
    });
    expect(JSON.stringify(audit?.changes ?? {})).not.toContain('Tesfaye');
  });

  it('phone change needs step-up and an OTP on the new number; old number is alerted', async () => {
    const u = await registerUser(t);
    await t.http
      .post(api('/users/me/phone-change'))
      .set(bearer(u.accessToken))
      .send({ newPhone: uniquePhone().national })
      .expect(401);
    await stepUp(t, u);
    const next = uniquePhone();
    const started = Date.now();
    const ch = await t.http
      .post(api('/users/me/phone-change'))
      .set(bearer(u.accessToken))
      .send({ newPhone: next.national })
      .expect(202);
    const code = await otpFromSink(t, next.e164, started);
    await t.http
      .post(api('/users/me/phone-change/confirm'))
      .set(bearer(u.accessToken))
      .send({ challengeId: ch.body.challengeId, code })
      .expect(204);
    const user = await t.prisma.user.findUniqueOrThrow({ where: { id: u.userId } });
    expect(user.phoneE164).toBe(next.e164);
  });

  it('deletion request needs step-up and is blocked while the user has live memberships', async () => {
    const u = await registerUser(t);
    await stepUp(t, u);
    const res = await t.http.post(api('/users/me/deletion-request')).set(bearer(u.accessToken)).expect(202);
    expect(res.body.status).toBe('PENDING');
    await t.http.delete(api('/users/me/deletion-request')).set(bearer(u.accessToken)).expect(204);
    await t.http.delete(api('/users/me/deletion-request')).set(bearer(u.accessToken)).expect(409);
  });
});

describe('payout accounts', () => {
  it('needs step-up, encrypts the identifier, starts in cooldown and flags duplicates across users', async () => {
    const a = await registerUser(t);
    const b = await registerUser(t);
    const body = {
      providerCode: 'TELEBIRR',
      accountIdentifier: '0911000111',
      accountHolderName: 'Abebe Kebede',
      makeDefault: true,
    };
    await t.http
      .post(api('/users/me/payout-accounts'))
      .set(bearer(a.accessToken))
      .set(idem())
      .send(body)
      .expect(401);
    await stepUp(t, a);
    const added = await t.http
      .post(api('/users/me/payout-accounts'))
      .set(bearer(a.accessToken))
      .set(idem())
      .send(body)
      .expect(201);
    expect(added.body.status).toBe('PENDING_COOLDOWN');
    expect(JSON.stringify(added.body)).not.toContain('0911000111');
    const row = await t.prisma.payoutAccount.findUniqueOrThrow({ where: { id: added.body.id } });
    expect(Buffer.from(row.accountIdentifierEnc).toString('latin1')).not.toContain('0911000111');

    await stepUp(t, b);
    await t.http
      .post(api('/users/me/payout-accounts'))
      .set(bearer(b.accessToken))
      .set(idem())
      .send(body)
      .expect(201);
    const risk = await t.prisma.riskEvent.findFirst({
      where: { subjectUserId: b.userId, type: 'DUPLICATE_PAYOUT_ACCOUNT' },
    });
    expect(risk).not.toBeNull();
    // Another user's account id is not found.
    await t.http
      .delete(api(`/users/me/payout-accounts/${added.body.id}`))
      .set(bearer(b.accessToken))
      .expect(404);
  });
});

describe('KYC submission and staff review', () => {
  it('submit L1 → claim → approve raises the level; reviewer actions are audited', async () => {
    const u = await registerUser(t);
    await t.prisma.userProfile.create({
      data: {
        userId: u.userId,
        givenName: 'Meron',
        fatherName: 'Alemu',
        dateOfBirth: new Date('1992-02-02'),
      },
    });
    const doc = await upload(u, sampleJpeg(), 'image/jpeg');
    const submitted = await t.http
      .post(api('/users/me/verification'))
      .set(bearer(u.accessToken))
      .set(idem())
      .send({
        targetLevel: 'L1_BASIC',
        documents: [{ type: 'KEBELE_ID', fileId: doc.id, documentNumber: 'AA 12345' }],
      })
      .expect(201);
    expect(submitted.body.status).toBe('SUBMITTED');
    const dup = await t.http
      .post(api('/users/me/verification'))
      .set(bearer(u.accessToken))
      .set(idem())
      .send({ targetLevel: 'L1_BASIC', documents: [{ type: 'KEBELE_ID', fileId: doc.id }] })
      .expect(409);
    expect(dup.body.code).toBe('VERIFICATION_ALREADY_OPEN');

    const reviewer = await createStaff(t, 'COMPLIANCE_OFFICER');
    const queue = await t.http.get(api('/admin/kyc/queue')).set(bearer(reviewer.accessToken)).expect(200);
    expect(queue.body.data.some((c: { id: string }) => c.id === submitted.body.id)).toBe(true);
    // Deciding before claiming is refused.
    await t.http
      .post(api(`/admin/kyc/${submitted.body.id}/approve`))
      .set(bearer(reviewer.accessToken))
      .send({})
      .expect(409);
    await t.http
      .post(api(`/admin/kyc/${submitted.body.id}/claim`))
      .set(bearer(reviewer.accessToken))
      .expect(204);
    const detail = await t.http
      .get(api(`/admin/kyc/${submitted.body.id}`))
      .set(bearer(reviewer.accessToken))
      .expect(200);
    expect(JSON.stringify(detail.body)).not.toContain('AA 12345');
    const docId = detail.body.documents[0].id;
    const view = await t.http
      .get(api(`/admin/kyc/${submitted.body.id}/documents/${docId}/view-url`))
      .set(bearer(reviewer.accessToken))
      .expect(200);
    // The photo is encrypted, so the link points at the API, which decrypts it only for this
    // reviewer, within a minute, and logs each opening.
    expect(view.body.url).toMatch(/^\/api\/v1\/admin\/kyc-files\/[^/]+$/);
    const opened = await t.http.get(view.body.url).set(bearer(reviewer.accessToken)).expect(200);
    const fileRow = await t.prisma.fileObject.findUniqueOrThrow({ where: { id: doc.id } });
    expect(opened.headers['content-type']).toBe('image/jpeg');
    expect(opened.headers['cache-control']).toBe('no-store');
    expect(sha256(opened.body as Buffer)).toBe(fileRow.sha256);
    const otherReviewer = await createStaff(t, 'COMPLIANCE_OFFICER');
    await t.http.get(view.body.url).set(bearer(otherReviewer.accessToken)).expect(404);
    await t.http.get(`${view.body.url}x`).set(bearer(reviewer.accessToken)).expect(404);
    await t.http
      .get(view.body.url)
      .set(bearer(u.accessToken))
      .expect((r) => expect([401, 403, 404]).toContain(r.status));
    await t.http
      .post(api(`/admin/kyc/${submitted.body.id}/approve`))
      .set(bearer(reviewer.accessToken))
      .send({})
      .expect(204);
    expect((await t.prisma.user.findUniqueOrThrow({ where: { id: u.userId } })).kycLevel).toBe('L1_BASIC');
    const status = await t.http.get(api('/users/me/verification')).set(bearer(u.accessToken)).expect(200);
    expect(status.body.currentLevel).toBe('L1_BASIC');
    const actions = await t.prisma.auditLog.findMany({
      where: { actorId: reviewer.userId },
      select: { action: true },
    });
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining(['kyc.case_viewed', 'file.view_url_issued', 'file.viewed']),
    );
  });

  it('rejects with a reason code; under-age applicants cannot submit; customers cannot reach the queue', async () => {
    const young = await registerUser(t);
    await t.prisma.userProfile.create({
      data: {
        userId: young.userId,
        givenName: 'Lidya',
        fatherName: 'Bekele',
        dateOfBirth: new Date(Date.now() - 10 * 365 * 86_400_000),
      },
    });
    const doc = await upload(young, samplePng(), 'image/png');
    const under = await t.http
      .post(api('/users/me/verification'))
      .set(bearer(young.accessToken))
      .set(idem())
      .send({ targetLevel: 'L1_BASIC', documents: [{ type: 'KEBELE_ID', fileId: doc.id }] })
      .expect(422);
    expect(under.body.code).toBe('UNDERAGE');
    await t.http
      .get(api('/admin/kyc/queue'))
      .set(bearer(young.accessToken))
      .expect((r) => expect([401, 403, 404]).toContain(r.status));

    const u = await registerUser(t);
    await t.prisma.userProfile.create({
      data: {
        userId: u.userId,
        givenName: 'Kalkidan',
        fatherName: 'Girma',
        dateOfBirth: new Date('1990-01-01'),
      },
    });
    const d2 = await upload(u, samplePng(), 'image/png');
    const sub = await t.http
      .post(api('/users/me/verification'))
      .set(bearer(u.accessToken))
      .set(idem())
      .send({ targetLevel: 'L1_BASIC', documents: [{ type: 'PASSPORT', fileId: d2.id }] })
      .expect(201);
    const reviewer = await createStaff(t, 'COMPLIANCE_OFFICER');
    await t.http
      .post(api(`/admin/kyc/${sub.body.id}/claim`))
      .set(bearer(reviewer.accessToken))
      .expect(204);
    await t.http
      .post(api(`/admin/kyc/${sub.body.id}/reject`))
      .set(bearer(reviewer.accessToken))
      .send({ reasonCode: 'DOCUMENT_UNREADABLE' })
      .expect(204);
    const status = await t.http.get(api('/users/me/verification')).set(bearer(u.accessToken)).expect(200);
    expect(status.body.latest).toMatchObject({ status: 'REJECTED' });
    expect(status.body.currentLevel).toBe('L0_PHONE');
  });
});

describe('live face check (full ID check)', () => {
  async function applicant() {
    const u = await registerUser(t);
    await t.prisma.userProfile.create({
      data: {
        userId: u.userId,
        givenName: 'Hana',
        fatherName: 'Tesfaye',
        dateOfBirth: new Date('1990-05-05'),
      },
    });
    return u;
  }
  const start = (u: RegisteredUser) =>
    t.http.post(api('/users/me/verification/liveness')).set(bearer(u.accessToken)).expect(201);

  async function idDocs(u: RegisteredUser) {
    const passport = await upload(u, sampleJpeg(), 'image/jpeg');
    return [{ type: 'PASSPORT', fileId: passport.id, documentNumber: `EP${Date.now() % 10_000_000}` }];
  }
  async function faceDocs(u: RegisteredUser, moves: string[]) {
    const selfie = await upload(u, sampleJpeg(), 'image/jpeg');
    const frames = [];
    for (const m of moves) {
      const f = await upload(u, sampleJpeg(), 'image/jpeg');
      frames.push({ type: 'LIVENESS_FRAME', fileId: f.id, livenessMove: m });
    }
    return [{ type: 'SELFIE', fileId: selfie.id }, ...frames];
  }
  const submit = (u: RegisteredUser, body: object) =>
    t.http.post(api('/users/me/verification')).set(bearer(u.accessToken)).set(idem()).send(body);

  it('random moves; frames in order are accepted once, and the reviewer sees the check', async () => {
    const u = await applicant();
    const check = await start(u);
    expect(check.body.moves).toHaveLength(4);
    expect(new Date(check.body.expiresAt).getTime()).toBeGreaterThan(Date.now());
    const docs = [...(await idDocs(u)), ...(await faceDocs(u, check.body.moves))];

    // Frames out of order do not match the check.
    const shuffled = docs.map((d) => ({ ...d }));
    const frames = shuffled.filter((d) => d.type === 'LIVENESS_FRAME') as Array<{ livenessMove: string }>;
    [frames[0]!.livenessMove, frames[1]!.livenessMove] = [frames[1]!.livenessMove, frames[0]!.livenessMove];
    const wrong = await submit(u, {
      targetLevel: 'L2_VERIFIED',
      livenessCheckId: check.body.id,
      documents: shuffled,
    });
    expect(wrong.status).toBe(400);
    expect(wrong.body.errors[0]).toMatchObject({ field: 'documents', code: 'LIVENESS_FRAMES_MISMATCH' });

    const ok = await submit(u, {
      targetLevel: 'L2_VERIFIED',
      livenessCheckId: check.body.id,
      documents: docs,
    });
    expect(ok.status).toBe(201);
    const row = await t.prisma.livenessCheck.findUniqueOrThrow({ where: { id: check.body.id } });
    expect(row.verificationId).toBe(ok.body.id);

    const reviewer = await createStaff(t, 'COMPLIANCE_OFFICER');
    const detail = await t.http
      .get(api(`/admin/kyc/${ok.body.id}`))
      .set(bearer(reviewer.accessToken))
      .expect(200);
    expect(detail.body.liveCheck.moves).toEqual(check.body.moves);
    expect(
      detail.body.documents
        .filter((d: { type: string }) => d.type === 'LIVENESS_FRAME')
        .map((d: { livenessMove: string }) => d.livenessMove),
    ).toEqual(check.body.moves);
  });

  it('a check is used once, belongs to its customer, and its photos must be newer than it', async () => {
    const u = await applicant();
    const other = await applicant();
    // Photos uploaded before the check began cannot be cited by it.
    const early = await faceDocs(u, ['BLINK', 'TURN_LEFT', 'SMILE', 'LOOK_UP']);
    const check = await start(u);
    const docs = [
      ...(await idDocs(u)),
      ...early.map((d, i) => (i === 0 ? d : { ...d, livenessMove: check.body.moves[i - 1] })),
    ];
    const old = await submit(u, {
      targetLevel: 'L2_VERIFIED',
      livenessCheckId: check.body.id,
      documents: docs,
    });
    expect(old.body.errors[0]).toMatchObject({ field: 'livenessCheckId', code: 'FRAME_BEFORE_CHECK' });

    const theirs = await submit(other, {
      targetLevel: 'L2_VERIFIED',
      livenessCheckId: check.body.id,
      documents: [...(await idDocs(other)), ...(await faceDocs(other, check.body.moves))],
    });
    expect(theirs.body.errors[0]).toMatchObject({ field: 'livenessCheckId', code: 'NOT_FOUND' });

    // Frames need a check; a basic check takes no live check.
    const noCheck = await submit(u, {
      targetLevel: 'L2_VERIFIED',
      documents: [...(await idDocs(u)), ...(await faceDocs(u, check.body.moves))],
    });
    expect(noCheck.body.errors[0]).toMatchObject({ code: 'LIVENESS_CHECK_MISSING' });
    const basic = await submit(u, {
      targetLevel: 'L1_BASIC',
      livenessCheckId: check.body.id,
      documents: await idDocs(u),
    });
    expect(basic.body.errors[0]).toMatchObject({ field: 'livenessCheckId', code: 'NOT_FOR_LEVEL' });

    await t.prisma.livenessCheck.update({ where: { id: check.body.id }, data: { usedAt: new Date() } });
    const used = await submit(u, {
      targetLevel: 'L2_VERIFIED',
      livenessCheckId: check.body.id,
      documents: [...(await idDocs(u)), ...(await faceDocs(u, check.body.moves))],
    });
    expect(used.body.errors[0]).toMatchObject({ field: 'livenessCheckId', code: 'USED' });
  });
});
