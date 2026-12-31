import { Inject, Injectable, Logger } from '@nestjs/common';
import type { AgreementSignature, Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { maskPhone } from '../../../common/phone/phone-number';
import { hmacSha256Hex } from '../../../common/security/crypto';
import { FieldCipher } from '../../../common/security/field-cipher';
import { Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import { ChallengeIssued, OtpService } from '../../auth/application/otp.service';
import type { Principal } from '../../auth/domain/principal';
import { FilesService } from '../../files/application/files.service';
import { OBJECT_STORAGE, ObjectStorage } from '../../files/infrastructure/object-storage';
import { documentAad } from '../../kyc/application/kyc.service';
import { rulesFromRow } from '../domain/rules';
import { LIVE_MEMBERSHIP } from '../domain/state-machines';
import { SIGNATURE_PROVIDER, SignatureProvider } from '../infrastructure/signature-provider';
import { agreementPdf, docLocale, FaceOnDocument } from './agreement-document';
import { GroupAccess } from './group-access';
import { Actor, MembershipEngine } from './membership-engine';

const SIGNABLE_GROUP = ['DRAFT', 'RECRUITING', 'READY'];
const MAX_SIGNATURE_BYTES = 1024 * 1024;
const MAX_FACE_BYTES = 8 * 1024 * 1024;

export interface SignInput {
  agreementHash: string;
  signatureFileId: string;
  challengeId: string;
  code: string;
}

/**
 * Signing an Ekub agreement: the member draws a signature (an uploaded PNG), confirms it with a
 * code sent by SMS to their own phone, and that confirms their membership. The server records
 * time, device and a keyed hash of the IP, then builds a signed PDF that the signer and the
 * group's organisers can download. The PDF shows the signer's verified face photo beside the
 * signature (the selfie of their approved ID check, from the live face check when they did one),
 * chosen when they sign. Sealing goes through a provider port (built-in by default).
 */
@Injectable()
export class SignaturesService {
  private readonly logger = new Logger('Signatures');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly access: GroupAccess,
    private readonly engine: MembershipEngine,
    private readonly otp: OtpService,
    private readonly files: FilesService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    @Inject(SIGNATURE_PROVIDER) private readonly provider: SignatureProvider,
    private readonly cipher: FieldCipher,
  ) {}

  /** Sends the code that confirms the signature to the member's own phone. */
  async sendCode(principal: Principal, groupId: string, client: ClientInfo): Promise<ChallengeIssued> {
    const { group } = await this.access.member(groupId, principal.userId, { statuses: LIVE_MEMBERSHIP });
    if (!SIGNABLE_GROUP.includes(group.status)) throw new AppError('INVALID_GROUP_STATE');
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: principal.userId } });
    if (!user.phoneE164) throw new AppError('INVALID_GROUP_STATE', 'Add a phone number first');
    return this.otp.issue(
      {
        purpose: 'SIGN_AGREEMENT',
        phoneE164: user.phoneE164,
        userId: user.id,
        locale: user.preferredLocale,
        device: null,
      },
      { ip: client.ip, deliver: true },
    );
  }

  async sign(principal: Principal, groupId: string, input: SignInput, client: ClientInfo) {
    // Cheap checks first, so a stale page or a bad upload does not use up the SMS code.
    const pre = await this.access.member(groupId, principal.userId, { statuses: LIVE_MEMBERSHIP });
    if (!SIGNABLE_GROUP.includes(pre.group.status)) throw new AppError('INVALID_GROUP_STATE');
    if (input.agreementHash !== pre.rules.agreementHash) {
      throw new AppError('AGREEMENT_HASH_MISMATCH', undefined, { currentHash: pre.rules.agreementHash });
    }
    await this.files.requireClean(this.prisma, principal.userId, [input.signatureFileId], 'SIGNATURE');
    // The code is single use: a wrong code costs an attempt.
    const { continuationToken } = await this.otp.verify(input.challengeId, input.code);
    const ctx = await this.otp.consumeContinuation(continuationToken, 'SIGN_AGREEMENT');
    if (ctx.userId !== principal.userId)
      throw new AppError('OTP_INVALID', undefined, { attemptsRemaining: 0 });
    const now = this.clock.now();
    const actor: Actor = { type: 'CUSTOMER', id: principal.userId };

    const signature = await this.prisma.inTransaction(async (tx) => {
      const { group, rules, membership } = await this.access.member(groupId, principal.userId, {
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      if (!SIGNABLE_GROUP.includes(group.status)) throw new AppError('INVALID_GROUP_STATE');
      if (input.agreementHash !== rules.agreementHash) {
        throw new AppError('AGREEMENT_HASH_MISMATCH', undefined, { currentHash: rules.agreementHash });
      }
      const existing = await tx.agreementSignature.findUnique({
        where: {
          membershipId_agreementHash: { membershipId: membership.id, agreementHash: rules.agreementHash },
        },
      });
      if (existing) {
        // Signed these exact rules before and was asked to confirm again (their place moved):
        // the signature stands, the membership is confirmed again.
        if (membership.status === 'PENDING_CONFIRMATION')
          await this.engine.confirm(tx, membership, rules, rules.agreementHash, actor);
        return existing;
      }
      const file = (
        await this.files.requireClean(tx, principal.userId, [input.signatureFileId], 'SIGNATURE')
      )[0]!;
      if (file.contentType !== 'image/png' || file.sizeBytes > MAX_SIGNATURE_BYTES) {
        throw new AppError('VALIDATION_FAILED', 'The signature must be a PNG image under 1 MB', {}, [
          { field: 'signatureFileId', code: 'NOT_A_SIGNATURE' },
        ]);
      }
      const profile = await tx.userProfile.findUnique({ where: { userId: principal.userId } });
      if (!profile) throw new AppError('PROFILE_INCOMPLETE', 'Add your full name first');
      const face = await verifiedFace(tx, principal.userId);
      const id = await this.verifiedId(tx, principal.userId);

      await this.engine.confirm(tx, membership, rules, rules.agreementHash, actor);
      const created = await tx.agreementSignature.create({
        data: {
          groupId,
          membershipId: membership.id,
          userId: principal.userId,
          ruleVersionId: rules.id,
          agreementHash: rules.agreementHash,
          signatureFileId: file.id,
          signerName: [profile.givenName, profile.fatherName, profile.grandfatherName]
            .filter(Boolean)
            .join(' '),
          otpVerifiedAt: now,
          signedAt: now,
          userAgent: client.userAgent?.slice(0, 300) ?? null,
          ipHash: client.ip ? hmacSha256Hex(this.config.hmacPepper, `ip:${client.ip}`) : null,
          provider: this.provider.name,
          faceFileId: face,
          idDocumentType: id?.type ?? null,
          idNumberMasked: id?.numberMasked ?? null,
        },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'agreement.signed',
        resourceType: 'agreement_signature',
        resourceId: created.id,
        groupId,
        outcome: 'SUCCESS',
        changes: {
          agreementHash: rules.agreementHash,
          membershipId: membership.id,
          otpVerified: true,
          facePhoto: face !== null,
          idDocument: id?.type ?? null,
        },
        ...clientAudit(client),
      });
      await this.outbox.add(tx, {
        aggregateType: 'ekub_group',
        aggregateId: groupId,
        eventType: 'agreement.signed',
        payload: { groupId, userId: principal.userId, signatureId: created.id },
      });
      return created;
    });

    const withDocument = await this.ensureDocument(signature).catch((err: unknown) => {
      // The signature stands; the PDF is built again on first download.
      this.logger.error({ err, signatureId: signature.id }, 'signed agreement PDF failed');
      return signature;
    });
    return view(withDocument);
  }

  /** Members see their own signatures; organisers and group admins see everyone's. */
  async list(principal: Principal, groupId: string) {
    const { membership } = await this.access.member(groupId, principal.userId);
    const manager = membership.role === 'ORGANIZER' || membership.role === 'GROUP_ADMIN';
    const rows = await this.prisma.agreementSignature.findMany({
      where: { groupId, ...(manager ? {} : { userId: principal.userId }) },
      orderBy: { signedAt: 'asc' },
    });
    return rows.map(view);
  }

  /** A 60-second link to the signed PDF, for the signer or the group's organisers. Audited. */
  async documentUrl(principal: Principal, groupId: string, signatureId: string, client: ClientInfo) {
    const { membership } = await this.access.member(groupId, principal.userId);
    const signature = await this.prisma.agreementSignature.findUnique({ where: { id: signatureId } });
    const manager = membership.role === 'ORGANIZER' || membership.role === 'GROUP_ADMIN';
    if (!signature || signature.groupId !== groupId || (signature.userId !== principal.userId && !manager)) {
      throw new AppError('NOT_FOUND');
    }
    const ready = await this.ensureDocument(signature);
    const file = await this.prisma.fileObject.findUniqueOrThrow({ where: { id: ready.documentFileId! } });
    const link = await this.files.downloadUrl(file, `ekub-agreement-${signature.id.slice(0, 8)}.pdf`);
    await this.audit.recordStandalone({
      actorType: 'CUSTOMER',
      actorId: principal.userId,
      action: 'agreement.document_downloaded',
      resourceType: 'agreement_signature',
      resourceId: signature.id,
      groupId,
      outcome: 'SUCCESS',
      changes: { own: signature.userId === principal.userId },
      ...clientAudit(client),
    });
    return link;
  }

  /** Every signed copy of a group, for staff (the record relied on if something goes wrong). */
  async staffList(groupId: string) {
    const rows = await this.prisma.agreementSignature.findMany({
      where: { groupId },
      orderBy: { signedAt: 'asc' },
    });
    return rows.map(view);
  }

  /** A 60-second link to a signed copy for a staff member. Audited. */
  async staffDocumentUrl(staffId: string, groupId: string, signatureId: string, client: ClientInfo) {
    const signature = await this.prisma.agreementSignature.findUnique({ where: { id: signatureId } });
    if (!signature || signature.groupId !== groupId) throw new AppError('NOT_FOUND');
    const ready = await this.ensureDocument(signature);
    const file = await this.prisma.fileObject.findUniqueOrThrow({ where: { id: ready.documentFileId! } });
    const link = await this.files.downloadUrl(file, `ekub-agreement-${signature.id.slice(0, 8)}.pdf`);
    await this.files.auditStaffDownload(staffId, file, client, `agreement_signature:${signature.id}`);
    return link;
  }

  /**
   * The identity document of the signer's most recent approved ID check: its type and its number
   * with all but the last four characters hidden. Only the masked form is kept on the signature.
   */
  private async verifiedId(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<{ type: string; numberMasked: string | null } | null> {
    const doc = await tx.verificationDocument.findFirst({
      where: { type: { in: [...ID_DOCUMENTS] }, verification: { userId, status: 'APPROVED' } },
      orderBy: { verification: { decidedAt: 'desc' } },
      select: { type: true, documentNumberEnc: true },
    });
    if (!doc) return null;
    let numberMasked: string | null = null;
    if (doc.documentNumberEnc) {
      try {
        numberMasked = maskIdNumber(
          this.cipher.decrypt(Buffer.from(doc.documentNumberEnc), documentAad(userId)),
        );
      } catch (err) {
        this.logger.warn({ err }, 'ID number could not be read for the signed copy');
      }
    }
    return { type: doc.type, numberMasked };
  }

  /** Checks a downloaded PDF against what was sealed when it was made. */
  async verifySeal(signature: AgreementSignature): Promise<boolean> {
    if (!signature.documentSha256 || !signature.providerReference) return false;
    return this.provider.verify(sealInput(signature, signature.documentSha256), signature.providerReference);
  }

  // ---------------------------------------------------------------- the signed PDF

  private async ensureDocument(signature: AgreementSignature): Promise<AgreementSignature> {
    if (signature.documentFileId) return signature;
    const [group, rules, user, sigFile] = await Promise.all([
      this.prisma.ekubGroup.findUniqueOrThrow({ where: { id: signature.groupId } }),
      this.prisma.ekubRuleVersion.findUniqueOrThrow({ where: { id: signature.ruleVersionId } }),
      this.prisma.user.findUniqueOrThrow({ where: { id: signature.userId } }),
      this.prisma.fileObject.findUniqueOrThrow({ where: { id: signature.signatureFileId } }),
    ]);
    const png = await this.storage.read('private', sigFile.objectKey, MAX_SIGNATURE_BYTES);
    const face = await this.facePhoto(signature);
    const pdf = await agreementPdf({
      signature,
      groupName: group.name,
      version: rules.version,
      spec: rulesFromRow(rules),
      phoneMasked: user.phoneE164 ? maskPhone(user.phoneE164) : null,
      signaturePng: png,
      face,
      locale: docLocale(user.preferredLocale),
    });
    const sha256 = createHash('sha256').update(pdf).digest('hex');
    const seal = await this.provider.seal(sealInput(signature, sha256));
    const key = `signed_agreement/${this.clock.now().toISOString().slice(0, 7)}/${randomUUID()}.pdf`;
    await this.storage.write('private', key, pdf, 'application/pdf');
    return this.prisma.inTransaction(async (tx) => {
      // Another request may have built it meanwhile: keep the first.
      const current = await tx.agreementSignature.findUniqueOrThrow({ where: { id: signature.id } });
      if (current.documentFileId) return current;
      const file = await tx.fileObject.create({
        data: {
          ownerId: signature.userId,
          purpose: 'SIGNED_AGREEMENT',
          bucket: this.storage.bucketName('private'),
          objectKey: key,
          contentType: 'application/pdf',
          sizeBytes: pdf.length,
          sha256,
          scanStatus: 'CLEAN', // generated by us, never user bytes (the signature PNG was scanned)
        },
      });
      return tx.agreementSignature.update({
        where: { id: signature.id },
        data: { documentFileId: file.id, documentSha256: sha256, providerReference: seal.reference },
      });
    });
  }

  /**
   * The face photo chosen at signing, and where it comes from, for the PDF. A photo that can no
   * longer be read (deleted with the account's data, say) leaves the card without one.
   */
  private async facePhoto(signature: AgreementSignature): Promise<FaceOnDocument | null> {
    if (!signature.faceFileId) return null;
    try {
      const file = await this.prisma.fileObject.findUniqueOrThrow({ where: { id: signature.faceFileId } });
      const bytes = await this.files.readForDocument(file, MAX_FACE_BYTES);
      const doc = await this.prisma.verificationDocument.findFirst({
        where: { fileId: file.id },
        select: { verificationId: true, verification: { select: { decidedAt: true } } },
      });
      const live = doc
        ? (await this.prisma.livenessCheck.count({ where: { verificationId: doc.verificationId } })) > 0
        : false;
      return { bytes, live, approvedAt: doc?.verification.decidedAt ?? null };
    } catch (err) {
      this.logger.warn({ err, signatureId: signature.id }, 'face photo not available for the signed copy');
      return null;
    }
  }
}

/**
 * The signer's verified face: the selfie of their most recently approved ID check, preferring
 * one that came with the live face check. Null when no approved check has a face photo.
 */
async function verifiedFace(tx: Prisma.TransactionClient, userId: string): Promise<string | null> {
  const selfies = await tx.verificationDocument.findMany({
    where: {
      type: 'SELFIE',
      verification: { userId, status: 'APPROVED' },
      file: { scanStatus: 'CLEAN', purgedAt: null },
    },
    select: { fileId: true, verificationId: true, verification: { select: { decidedAt: true } } },
  });
  if (!selfies.length) return null;
  const live = new Set(
    (
      await tx.livenessCheck.findMany({
        where: { verificationId: { in: selfies.map((s) => s.verificationId) } },
        select: { verificationId: true },
      })
    ).map((c) => c.verificationId),
  );
  selfies.sort(
    (a, b) =>
      Number(live.has(b.verificationId)) - Number(live.has(a.verificationId)) ||
      (b.verification.decidedAt?.getTime() ?? 0) - (a.verification.decidedAt?.getTime() ?? 0),
  );
  return selfies[0]!.fileId;
}

/** Identity documents (not selfies or proofs of address), as the ID check records them. */
const ID_DOCUMENTS = ['FAYDA_NATIONAL_ID', 'KEBELE_ID', 'PASSPORT', 'DRIVING_LICENSE'] as const;

/** "ET1234567" → "•••••4567": enough to match a document in hand, not to copy it. */
export function maskIdNumber(raw: string): string | null {
  const clean = raw.replace(/\s+/g, '');
  if (!clean) return null;
  const shown = clean.length > 4 ? clean.slice(-4) : clean.slice(-1);
  return `${'•'.repeat(Math.max(3, clean.length - shown.length))}${shown}`;
}

function sealInput(s: AgreementSignature, documentSha256: string) {
  return { signatureId: s.id, signerUserId: s.userId, documentSha256, signedAt: s.signedAt };
}

function view(s: AgreementSignature) {
  return {
    id: s.id,
    membershipId: s.membershipId,
    signerName: s.signerName,
    agreementHash: s.agreementHash,
    signedAt: s.signedAt,
    otpVerifiedAt: s.otpVerifiedAt,
    provider: s.provider,
    documentReady: s.documentFileId !== null,
    facePhoto: s.faceFileId !== null,
    idDocumentType: s.idDocumentType,
  };
}
