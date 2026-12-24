import { Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { DocumentType, IdentityVerification, KycLevel, Prisma } from '@prisma/client';
import { ageInYears, kycAtLeast } from '../../../common/domain/kyc-level';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { hmacSha256Hex } from '../../../common/security/crypto';
import { FieldCipher } from '../../../common/security/field-cipher';
import { Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { FilesService } from '../../files/application/files.service';
import {
  documentNumberProblem,
  faceMovementProblem,
  KYC_REASON_CODES,
  KycReasonCode,
  missingRequirements,
  normaliseDocumentNumber,
  OPEN_VERIFICATION_STATUSES,
  pickLivenessMoves,
  requiredDocumentsFor,
} from '../domain/requirements';

/** A live check must be cited by a verification within this time of starting it. */
export const LIVENESS_CHECK_MINUTES = 30;

export interface SubmitDocumentInput {
  type: DocumentType;
  fileId: string;
  documentNumber?: string;
  issuedOn?: string;
  expiresOn?: string;
  /** LIVENESS_FRAME only: the move the frame shows. */
  livenessMove?: string;
}

export interface SubmitVerificationInput {
  targetLevel: Exclude<KycLevel, 'L0_PHONE'>;
  documents: SubmitDocumentInput[];
  /** The live face check whose frames are among the documents (full check only). */
  livenessCheckId?: string;
}

export interface LivenessCheckView {
  id: string;
  moves: string[];
  expiresAt: Date;
}

export interface VerificationView {
  id: string;
  status: string;
  targetLevel: string;
  submittedAt: Date | null;
  decidedAt: Date | null;
  rejectionReason: { code: string; message: string } | null;
  requiredDocuments: string[];
  documents: Array<{ type: string }>;
}

export const documentAad = (userId: string) => `kyc-doc:${userId}`;

@Injectable()
export class KycService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly clock: Clock,
    private readonly cipher: FieldCipher,
    private readonly files: FilesService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async status(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { kycLevel: true },
    });
    const rows = await this.prisma.identityVerification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: { documents: { select: { type: true } } },
    });
    const [latest, ...rest] = rows.map(view);
    return { currentLevel: user.kycLevel, latest: latest ?? null, history: rest };
  }

  /**
   * Starts a live face check: picks the moves at random and remembers them. The phone shows them
   * one by one and keeps a frame of each; the verification that follows must carry those frames
   * in this order, all uploaded after this moment, within [LIVENESS_CHECK_MINUTES].
   */
  async startLivenessCheck(principal: Principal, client: ClientInfo): Promise<LivenessCheckView> {
    const now = this.clock.now();
    const moves = pickLivenessMoves((n) => randomInt(0, n));
    const check = await this.prisma.inTransaction(async (tx) => {
      const created = await tx.livenessCheck.create({
        data: {
          userId: principal.userId,
          moves,
          // created_at is the database's clock, like the files' it is compared with.
          expiresAt: new Date(now.getTime() + LIVENESS_CHECK_MINUTES * 60_000),
        },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'kyc.liveness_started',
        resourceType: 'liveness_check',
        resourceId: created.id,
        outcome: 'SUCCESS',
        changes: { moves },
        ...clientAudit(client),
      });
      return created;
    });
    return { id: check.id, moves: check.moves, expiresAt: check.expiresAt };
  }

  async submit(
    principal: Principal,
    input: SubmitVerificationInput,
    client: ClientInfo,
  ): Promise<VerificationView> {
    const now = this.clock.now();
    const today = now.toISOString().slice(0, 10);
    const fileIds = input.documents.map((d) => d.fileId);
    if (new Set(fileIds).size !== fileIds.length) {
      throw new AppError('VALIDATION_FAILED', 'Each document needs its own file', {}, [
        { field: 'documents', code: 'DUPLICATE_FILE' },
      ]);
    }
    for (const [i, d] of input.documents.entries()) {
      if (d.expiresOn && d.expiresOn <= today) {
        throw new AppError('DOCUMENT_EXPIRED', undefined, {}, [
          { field: `documents.${i}.expiresOn`, code: 'EXPIRED' },
        ]);
      }
      const problem = d.documentNumber
        ? documentNumberProblem(d.type, normaliseDocumentNumber(d.documentNumber))
        : null;
      if (problem) {
        throw new AppError('VALIDATION_FAILED', 'The Fayda number (FAN) has 16 digits', {}, [
          { field: `documents.${i}.documentNumber`, code: problem },
        ]);
      }
      if (d.issuedOn && d.issuedOn > today) {
        throw new AppError('VALIDATION_FAILED', undefined, {}, [
          { field: `documents.${i}.issuedOn`, code: 'IN_FUTURE' },
        ]);
      }
    }
    const full = input.targetLevel === 'L2_VERIFIED';
    const hasFrames = input.documents.some((d) => d.type === 'LIVENESS_FRAME' || d.livenessMove);
    const missing = missingRequirements(input.targetLevel, input.documents);
    // Without the live check, the turned photos of older apps and the web are what is missing.
    if (full && !input.livenessCheckId && !hasFrames && !this.config.get('KYC_LIVENESS_REQUIRED')) {
      for (const f of ['SELFIE_LEFT', 'SELFIE_RIGHT'] as const)
        if (!input.documents.some((d) => d.type === f)) missing.push(f);
    }
    if (missing.length) {
      throw new AppError('VALIDATION_FAILED', 'Required documents missing', { missing }, [
        { field: 'documents', code: 'REQUIREMENTS_NOT_MET' },
      ]);
    }
    if (!full && (input.livenessCheckId || hasFrames)) {
      throw new AppError('VALIDATION_FAILED', 'The live face check belongs to the full ID check', {}, [
        { field: 'livenessCheckId', code: 'NOT_FOR_LEVEL' },
      ]);
    }
    if (full && !input.livenessCheckId) this.requireFaceMovement(input.documents, null);

    try {
      const created = await this.prisma.inTransaction(async (tx) => {
        // Serialises submissions per user (one open verification at a time).
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${principal.userId}::uuid FOR UPDATE`;
        const user = await tx.user.findUniqueOrThrow({
          where: { id: principal.userId },
          include: { profile: true },
        });
        if (kycAtLeast(user.kycLevel, input.targetLevel)) {
          throw new AppError('VALIDATION_FAILED', 'Already verified at this level', {}, [
            { field: 'targetLevel', code: 'ALREADY_AT_LEVEL' },
          ]);
        }
        const p = user.profile;
        if (!p?.givenName || !p.fatherName || !p.dateOfBirth) {
          throw new AppError('PROFILE_INCOMPLETE', 'Add your full name and date of birth first');
        }
        if (ageInYears(p.dateOfBirth, now) < this.config.get('KYC_MIN_AGE_YEARS'))
          throw new AppError('UNDERAGE');

        const open = await tx.identityVerification.findMany({
          where: { userId: user.id, status: { in: [...OPEN_VERIFICATION_STATUSES] } },
        });
        // A request for more information is answered by a new submission that supersedes it.
        if (open.some((v) => v.status !== 'INFO_REQUESTED')) throw new AppError('VERIFICATION_ALREADY_OPEN');

        await this.files.requireClean(tx, user.id, fileIds, 'KYC_DOCUMENT');
        const live = input.livenessCheckId
          ? await this.requireLivenessCheck(tx, user.id, input.livenessCheckId, input.documents, now)
          : null;

        const verification = await tx.identityVerification.create({
          data: { userId: user.id, targetLevel: input.targetLevel, status: 'SUBMITTED', submittedAt: now },
        });
        if (live) {
          // Used once: a second verification citing the same check finds it taken.
          const used = await tx.livenessCheck.updateMany({
            where: { id: live, usedAt: null },
            data: { usedAt: now, verificationId: verification.id },
          });
          if (used.count !== 1) throw livenessProblem('USED');
        }
        for (const prev of open) {
          await tx.identityVerification.update({
            where: { id: prev.id },
            data: { status: 'SUPERSEDED', supersededById: verification.id, decidedAt: now },
          });
        }

        const duplicates: string[] = [];
        for (const d of input.documents) {
          const number = d.documentNumber ? normaliseDocumentNumber(d.documentNumber) : null;
          const hash = number ? hmacSha256Hex(this.config.hmacPepper, `kyc-doc:${d.type}:${number}`) : null;
          if (hash) {
            const other = await tx.verificationDocument.findFirst({
              where: { documentNumberHash: hash, verification: { userId: { not: user.id } } },
              select: { id: true },
            });
            if (other) duplicates.push(d.type);
          }
          await tx.verificationDocument.create({
            data: {
              verificationId: verification.id,
              type: d.type,
              fileId: d.fileId,
              documentNumberEnc: number ? this.cipher.encrypt(number, documentAad(user.id)) : null,
              documentNumberHash: hash,
              issuedOn: d.issuedOn ? new Date(`${d.issuedOn}T00:00:00Z`) : null,
              expiresOn: d.expiresOn ? new Date(`${d.expiresOn}T00:00:00Z`) : null,
              livenessMove: d.type === 'LIVENESS_FRAME' ? (d.livenessMove ?? null) : null,
            },
          });
        }
        if (duplicates.length) {
          // The applicant sees an ordinary "in review"; compliance sees the signal.
          await tx.riskEvent.create({
            data: {
              type: 'DUPLICATE_ID',
              severity: 'HIGH',
              isBlocking: true,
              subjectUserId: user.id,
              details: { verificationId: verification.id, documentTypes: duplicates },
            },
          });
        }
        await this.outbox.add(tx, {
          aggregateType: 'identity_verification',
          aggregateId: verification.id,
          eventType: 'kyc.submitted',
          payload: { userId: user.id, targetLevel: input.targetLevel },
        });
        await this.audit.record(tx, {
          actorType: 'CUSTOMER',
          actorId: user.id,
          action: 'kyc.submitted',
          resourceType: 'identity_verification',
          resourceId: verification.id,
          outcome: 'SUCCESS',
          changes: {
            targetLevel: input.targetLevel,
            documentTypes: input.documents.map((d) => d.type),
            liveCheck: !!live,
          },
          ...clientAudit(client),
        });
        return tx.identityVerification.findUniqueOrThrow({
          where: { id: verification.id },
          include: { documents: { select: { type: true } } },
        });
      });
      return view(created);
    } catch (err) {
      // A file already attached to another verification (unique file_id).
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new AppError('FILE_NOT_READY', 'A file was already used in another verification');
      }
      throw err;
    }
  }

  private requireFaceMovement(docs: SubmitDocumentInput[], moves: readonly string[] | null): void {
    const problem = faceMovementProblem(docs, moves, this.config.get('KYC_LIVENESS_REQUIRED'));
    if (problem) {
      throw new AppError('VALIDATION_FAILED', 'The face check is not complete', { missing: [problem] }, [
        { field: 'documents', code: problem },
      ]);
    }
  }

  /**
   * The cited live check is this customer's, unused and in time, its frames match its moves,
   * and the face photos were uploaded after it began (so they cannot be older recordings).
   * Returns the check's id.
   */
  private async requireLivenessCheck(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
    docs: SubmitDocumentInput[],
    now: Date,
  ): Promise<string> {
    const check = await tx.livenessCheck.findUnique({ where: { id } });
    if (!check || check.userId !== userId) throw livenessProblem('NOT_FOUND');
    if (check.usedAt) throw livenessProblem('USED');
    if (check.expiresAt <= now) throw livenessProblem('EXPIRED');
    this.requireFaceMovement(docs, check.moves);
    const faceFiles = docs
      .filter((d) => d.type === 'LIVENESS_FRAME' || d.type === 'SELFIE')
      .map((d) => d.fileId);
    const files = await tx.fileObject.findMany({
      where: { id: { in: faceFiles } },
      select: { createdAt: true },
    });
    if (files.length !== faceFiles.length || files.some((f) => f.createdAt < check.createdAt)) {
      throw livenessProblem('FRAME_BEFORE_CHECK');
    }
    return check.id;
  }
}

function livenessProblem(code: 'NOT_FOUND' | 'USED' | 'EXPIRED' | 'FRAME_BEFORE_CHECK'): AppError {
  return new AppError('VALIDATION_FAILED', 'Do the live face check again', {}, [
    { field: 'livenessCheckId', code },
  ]);
}

export function reasonOf(code: string | null): { code: string; message: string } | null {
  if (!code) return null;
  const message = (KYC_REASON_CODES as Record<string, string>)[code] ?? KYC_REASON_CODES.OTHER;
  return { code: code as KycReasonCode, message };
}

function view(v: IdentityVerification & { documents: Array<{ type: DocumentType }> }): VerificationView {
  return {
    id: v.id,
    status: v.status,
    targetLevel: v.targetLevel,
    submittedAt: v.submittedAt,
    decidedAt: v.decidedAt,
    rejectionReason:
      v.status === 'REJECTED' || v.status === 'INFO_REQUESTED' ? reasonOf(v.rejectionReasonCode) : null,
    requiredDocuments: v.targetLevel === 'L0_PHONE' ? [] : requiredDocumentsFor(v.targetLevel),
    documents: v.documents.map((d) => ({ type: d.type })),
  };
}
