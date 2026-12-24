import { Injectable } from '@nestjs/common';
import { Prisma, ReviewAction, VerificationStatus } from '@prisma/client';
import { kycAtLeast } from '../../../common/domain/kyc-level';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, Page, toPage } from '../../../common/http/pagination';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { maskPhone } from '../../../common/phone/phone-number';
import { FieldCipher } from '../../../common/security/field-cipher';
import { Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import { FilesService } from '../../files/application/files.service';
import { KYC_REASON_CODES, KycReasonCode } from '../domain/requirements';
import { documentAad } from './kyc.service';

export type KycDecision = 'APPROVE' | 'REJECT' | 'REQUEST_INFO';

const QUEUE_STATUSES: VerificationStatus[] = ['SUBMITTED', 'IN_REVIEW'];

export interface QueueItem {
  id: string;
  status: string;
  targetLevel: string;
  submittedAt: Date | null;
  applicant: { userId: string; phoneMasked: string | null; kycLevel: string };
  documentTypes: string[];
  claimedById: string | null;
  openRiskEvents: number;
}

/**
 * Manual identity review (docs/05 §15): reviewers claim a submission so it is reviewed once,
 * every PII read and document view is audited, and decisions need a fresh TOTP step-up.
 */
@Injectable()
export class KycReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly cipher: FieldCipher,
    private readonly files: FilesService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async queue(q: { status?: VerificationStatus; limit: number; cursor?: string }): Promise<Page<QueueItem>> {
    const after = decodeCursor(q.cursor);
    const statuses = q.status ? [q.status] : QUEUE_STATUSES;
    const afterDate = after?.k ? new Date(after.k) : null;
    const rows = await this.prisma.identityVerification.findMany({
      where: {
        status: { in: statuses },
        ...(after &&
          afterDate && {
            OR: [{ submittedAt: { gt: afterDate } }, { submittedAt: afterDate, id: { gt: after.id } }],
          }),
      },
      orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
      take: q.limit + 1,
      include: {
        user: { select: { id: true, phoneE164: true, kycLevel: true } },
        documents: { select: { type: true } },
        reviews: { where: { action: 'CLAIM' }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    const risk = await this.prisma.riskEvent.groupBy({
      by: ['subjectUserId'],
      where: { subjectUserId: { in: rows.map((r) => r.userId) }, status: 'OPEN' },
      _count: { _all: true },
    });
    return toPage(
      rows,
      q.limit,
      (r) => ({
        id: r.id,
        status: r.status,
        targetLevel: r.targetLevel,
        submittedAt: r.submittedAt,
        applicant: {
          userId: r.user.id,
          phoneMasked: r.user.phoneE164 ? maskPhone(r.user.phoneE164) : null,
          kycLevel: r.user.kycLevel,
        },
        documentTypes: r.documents.map((d) => d.type),
        claimedById: r.status === 'IN_REVIEW' ? (r.reviews[0]?.reviewerId ?? null) : null,
        openRiskEvents: risk.find((x) => x.subjectUserId === r.userId)?._count._all ?? 0,
      }),
      (r) => ({ k: r.submittedAt?.toISOString(), id: r.id }),
    );
  }

  /** Full case view for the reviewer. Contains PII, so every read is audited. */
  async detail(staffId: string, id: string, client: ClientInfo) {
    const v = await this.prisma.identityVerification.findUnique({
      where: { id },
      include: {
        user: { include: { profile: true } },
        documents: { orderBy: { createdAt: 'asc' } },
        reviews: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!v) throw new AppError('NOT_FOUND');
    await this.audit.recordStandalone({
      actorType: 'STAFF',
      actorId: staffId,
      action: 'kyc.case_viewed',
      resourceType: 'identity_verification',
      resourceId: v.id,
      outcome: 'SUCCESS',
      ...clientAudit(client),
    });
    const duplicateHashes = new Set(
      (
        await this.prisma.verificationDocument.findMany({
          where: {
            documentNumberHash: {
              in: v.documents.map((d) => d.documentNumberHash).filter((h): h is string => !!h),
            },
            verification: { userId: { not: v.userId } },
          },
          select: { documentNumberHash: true },
        })
      ).map((d) => d.documentNumberHash),
    );
    const live = await this.prisma.livenessCheck.findUnique({ where: { verificationId: v.id } });
    const p = v.user.profile;
    return {
      id: v.id,
      status: v.status,
      targetLevel: v.targetLevel,
      submittedAt: v.submittedAt,
      decidedAt: v.decidedAt,
      applicant: {
        userId: v.user.id,
        phoneMasked: v.user.phoneE164 ? maskPhone(v.user.phoneE164) : null,
        kycLevel: v.user.kycLevel,
        givenName: p?.givenName ?? null,
        fatherName: p?.fatherName ?? null,
        grandfatherName: p?.grandfatherName ?? null,
        dateOfBirth: p?.dateOfBirth ? p.dateOfBirth.toISOString().slice(0, 10) : null,
      },
      documents: v.documents.map((d) => {
        const number = d.documentNumberEnc
          ? this.cipher.decrypt(Buffer.from(d.documentNumberEnc), documentAad(v.userId))
          : null;
        return {
          id: d.id,
          type: d.type,
          issuedOn: d.issuedOn ? d.issuedOn.toISOString().slice(0, 10) : null,
          expiresOn: d.expiresOn ? d.expiresOn.toISOString().slice(0, 10) : null,
          documentNumberMasked: number ? `****${number.slice(-4)}` : null,
          duplicateElsewhere: !!d.documentNumberHash && duplicateHashes.has(d.documentNumberHash),
          livenessMove: d.livenessMove,
        };
      }),
      liveCheck: live
        ? {
            moves: live.moves,
            startedAt: live.createdAt,
            submittedAt: live.usedAt ?? v.submittedAt ?? live.createdAt,
          }
        : null,
      reviews: v.reviews.map((r) => ({
        action: r.action,
        reviewerId: r.reviewerId,
        reasonCode: r.reasonCode,
        note: r.note,
        createdAt: r.createdAt,
      })),
    };
  }

  async claim(staffId: string, id: string, client: ClientInfo): Promise<void> {
    await this.prisma.inTransaction(async (tx) => {
      const v = await this.lock(tx, id);
      if (v.status === 'IN_REVIEW') {
        if ((await this.claimer(tx, id)) === staffId) return;
        throw new AppError('CONFLICT', 'Already claimed by another reviewer');
      }
      if (v.status !== 'SUBMITTED') throw new AppError('VERIFICATION_NOT_REVIEWABLE');
      await tx.identityVerification.update({ where: { id }, data: { status: 'IN_REVIEW' } });
      await this.review(tx, id, staffId, 'CLAIM', null, null);
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staffId,
        action: 'kyc.claimed',
        resourceType: 'identity_verification',
        resourceId: id,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
    });
  }

  async decide(
    staffId: string,
    id: string,
    decision: KycDecision,
    input: { reasonCode?: string; note?: string },
    client: ClientInfo,
  ): Promise<void> {
    if (decision !== 'APPROVE' && !(input.reasonCode && input.reasonCode in KYC_REASON_CODES)) {
      throw new AppError('VALIDATION_FAILED', 'A valid reason code is required', {}, [
        { field: 'reasonCode', code: 'REQUIRED' },
      ]);
    }
    const now = this.clock.now();
    await this.prisma.inTransaction(async (tx) => {
      const v = await this.lock(tx, id);
      if (v.status !== 'IN_REVIEW' || (await this.claimer(tx, id)) !== staffId) {
        throw new AppError('VERIFICATION_NOT_REVIEWABLE', 'Claim the case before deciding');
      }
      if (v.userId === staffId) throw new AppError('FORBIDDEN', 'Reviewers cannot decide their own case');

      const status: VerificationStatus =
        decision === 'APPROVE' ? 'APPROVED' : decision === 'REJECT' ? 'REJECTED' : 'INFO_REQUESTED';
      let expiresAt: Date | null = null;
      if (decision === 'APPROVE') {
        const docs = await tx.verificationDocument.findMany({ where: { verificationId: id } });
        const expiries = docs.map((d) => d.expiresOn).filter((d): d is Date => !!d);
        expiresAt = expiries.length ? new Date(Math.min(...expiries.map((d) => d.getTime()))) : null;
        const user = await tx.user.findUniqueOrThrow({ where: { id: v.userId } });
        if (!kycAtLeast(user.kycLevel, v.targetLevel)) {
          await tx.user.update({
            where: { id: v.userId },
            data: { kycLevel: v.targetLevel, version: { increment: 1 } },
          });
        }
      }
      await tx.identityVerification.update({
        where: { id },
        data: {
          status,
          decidedAt: now,
          expiresAt,
          rejectionReasonCode: decision === 'APPROVE' ? null : (input.reasonCode as KycReasonCode),
        },
      });
      const action: ReviewAction =
        decision === 'APPROVE' ? 'APPROVE' : decision === 'REJECT' ? 'REJECT' : 'REQUEST_INFO';
      await this.review(tx, id, staffId, action, input.reasonCode ?? null, input.note ?? null);
      await this.outbox.add(tx, {
        aggregateType: 'identity_verification',
        aggregateId: id,
        eventType: `kyc.${status.toLowerCase()}`,
        payload: { userId: v.userId, targetLevel: v.targetLevel, reasonCode: input.reasonCode ?? null },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staffId,
        action: `kyc.${decision.toLowerCase()}`,
        resourceType: 'identity_verification',
        resourceId: id,
        outcome: 'SUCCESS',
        reason: input.reasonCode ?? null,
        changes: { targetLevel: v.targetLevel, subjectUserId: v.userId },
        ...clientAudit(client),
      });
    });
  }

  /** 60-second link to one document of a case under review; issuing and opening are audited. */
  async documentViewUrl(staffId: string, id: string, documentId: string, client: ClientInfo) {
    const doc = await this.prisma.verificationDocument.findFirst({
      where: { id: documentId, verificationId: id },
      include: { file: true },
    });
    if (!doc) throw new AppError('NOT_FOUND');
    const ext =
      doc.file.contentType === 'application/pdf'
        ? 'pdf'
        : doc.file.contentType === 'image/png'
          ? 'png'
          : 'jpg';
    const issued = await this.files.staffViewUrl(staffId, doc.file, `${doc.type.toLowerCase()}.${ext}`);
    await this.files.auditStaffDownload(staffId, doc.file, client, `kyc:${id}:${doc.type}`);
    return issued;
  }

  private async lock(tx: Tx, id: string) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`SELECT id FROM identity_verifications WHERE id = ${id}::uuid FOR UPDATE`,
    );
    if (!rows.length) throw new AppError('NOT_FOUND');
    return tx.identityVerification.findUniqueOrThrow({ where: { id } });
  }

  private async claimer(tx: Tx, id: string): Promise<string | null> {
    const claim = await tx.verificationReview.findFirst({
      where: { verificationId: id, action: 'CLAIM' },
      orderBy: { createdAt: 'desc' },
    });
    return claim?.reviewerId ?? null;
  }

  private review(
    tx: Tx,
    verificationId: string,
    reviewerId: string,
    action: ReviewAction,
    reasonCode: string | null,
    note: string | null,
  ) {
    return tx.verificationReview.create({ data: { verificationId, reviewerId, action, reasonCode, note } });
  }
}
