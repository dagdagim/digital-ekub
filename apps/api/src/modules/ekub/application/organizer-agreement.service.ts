import { Injectable } from '@nestjs/common';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { hmacSha256Hex } from '../../../common/security/crypto';
import { Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import {
  AGREEMENT_LOCALES,
  AgreementLocale,
  agreementText,
  ORGANIZER_AGREEMENT_VERSION,
  organizerAgreementHash,
} from '../domain/organizer-agreement';
import { PlatformFeesReader } from './platform-fees.reader';

/**
 * The organizer agreement for Ekubs run through the company account (domain/organizer-agreement):
 * the current terms with the commission in them, the organizer's acceptance, and the check that
 * creating such an Ekub runs.
 */
@Injectable()
export class OrganizerAgreementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly fees: PlatformFeesReader,
  ) {}

  /** The terms as they stand now, in every app language, and whether this organizer accepted them. */
  async current(userId: string) {
    const rate = await this.fees.current('PAYOUT_SERVICE_FEE');
    const hash = organizerAgreementHash(rate);
    const accepted = await this.prisma.organizerAgreementAcceptance.findUnique({
      where: { userId_textHash: { userId, textHash: hash } },
    });
    const last = accepted
      ? null
      : await this.prisma.organizerAgreementAcceptance.findFirst({
          where: { userId },
          orderBy: { acceptedAt: 'desc' },
        });
    return {
      version: ORGANIZER_AGREEMENT_VERSION,
      textHash: hash,
      feeScheduleId: rate?.scheduleId ?? null,
      basisPoints: rate?.basisPoints ?? 0,
      fixedAmount: rate?.fixedAmount ?? null,
      text: Object.fromEntries(AGREEMENT_LOCALES.map((l) => [l, agreementText(rate, l)])) as Record<
        AgreementLocale,
        ReturnType<typeof agreementText>
      >,
      accepted: accepted !== null,
      acceptedAt: accepted?.acceptedAt.toISOString() ?? null,
      /** They accepted earlier terms; the rate or the text has changed since. */
      changedSinceLastAcceptance: last !== null,
    };
  }

  /**
   * Records acceptance of the terms the organizer was shown. `textHash` must be today's: if staff
   * changed the rate while they were reading, they see the new terms instead of agreeing blind.
   */
  async accept(
    principal: Principal,
    input: { textHash: string; locale: AgreementLocale },
    client: ClientInfo,
  ) {
    return this.prisma.inTransaction(async (tx) => {
      const rate = await this.fees.current('PAYOUT_SERVICE_FEE', tx);
      const hash = organizerAgreementHash(rate);
      if (input.textHash !== hash) {
        throw new AppError('ORGANIZER_AGREEMENT_OUTDATED', undefined, { textHash: hash });
      }
      const existing = await tx.organizerAgreementAcceptance.findUnique({
        where: { userId_textHash: { userId: principal.userId, textHash: hash } },
      });
      if (existing) return { acceptedAt: existing.acceptedAt.toISOString(), textHash: hash };
      const row = await tx.organizerAgreementAcceptance.create({
        data: {
          userId: principal.userId,
          version: ORGANIZER_AGREEMENT_VERSION,
          feeScheduleId: rate?.scheduleId ?? null,
          basisPoints: rate?.basisPoints ?? 0,
          textHash: hash,
          locale: input.locale,
          acceptedAt: this.clock.now(),
          userAgent: client.userAgent?.slice(0, 300) ?? null,
          ipHash: client.ip ? hmacSha256Hex(this.config.hmacPepper, `ip:${client.ip}`) : null,
        },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'organizer_agreement.accepted',
        resourceType: 'organizer_agreement_acceptance',
        resourceId: row.id,
        outcome: 'SUCCESS',
        changes: {
          version: ORGANIZER_AGREEMENT_VERSION,
          textHash: hash,
          feeScheduleId: row.feeScheduleId,
          basisPoints: row.basisPoints,
          locale: input.locale,
        },
        ...clientAudit(client),
      });
      return { acceptedAt: row.acceptedAt.toISOString(), textHash: hash };
    });
  }

  /** Throws unless the organizer accepted the terms in force now (same rate, same text). */
  async assertAccepted(tx: Tx, userId: string): Promise<void> {
    const rate = await this.fees.current('PAYOUT_SERVICE_FEE', tx);
    const hash = organizerAgreementHash(rate);
    const ok = await tx.organizerAgreementAcceptance.findUnique({
      where: { userId_textHash: { userId, textHash: hash } },
      select: { id: true },
    });
    if (!ok) {
      throw new AppError('ORGANIZER_AGREEMENT_REQUIRED', undefined, {
        textHash: hash,
        basisPoints: rate?.basisPoints ?? 0,
      });
    }
  }

  /** Staff view: who accepted which terms, newest first. */
  async adminList(q: { limit: number; cursor?: string; userId?: string }) {
    const rows = await this.prisma.organizerAgreementAcceptance.findMany({
      where: q.userId ? { userId: q.userId } : {},
      orderBy: { id: 'desc' },
      take: q.limit + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
      include: {
        user: { select: { profile: { select: { displayName: true, givenName: true, fatherName: true } } } },
      },
    });
    const page = rows.slice(0, q.limit);
    return {
      data: page.map((r) => ({
        id: r.id,
        userId: r.userId,
        organizerName:
          r.user.profile?.displayName ??
          (r.user.profile ? `${r.user.profile.givenName} ${r.user.profile.fatherName}` : null),
        version: r.version,
        basisPoints: r.basisPoints,
        feeScheduleId: r.feeScheduleId,
        locale: r.locale,
        acceptedAt: r.acceptedAt.toISOString(),
      })),
      page: { nextCursor: rows.length > q.limit ? page[page.length - 1]!.id : null, limit: q.limit },
    };
  }
}
