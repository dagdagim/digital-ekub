import { Inject, Injectable } from '@nestjs/common';
import { KycLevel, Prisma, SavingsCertificate } from '@prisma/client';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { trustForUsers } from '../../../common/domain/trust';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { Money } from '../../../common/money/money';
import { PdfWriter } from '../../../common/pdf/pdf-writer';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { canonicalJson, hmacSha256Hex, safeEqualHex } from '../../../common/security/crypto';
import { Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { FilesService } from '../../files/application/files.service';
import { OBJECT_STORAGE, ObjectStorage } from '../../files/infrastructure/object-storage';

/** Crockford base32 without I, L, O, U: easy to read aloud and type. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export interface CertificateSnapshot {
  v: 1;
  number: string;
  issuedAt: string;
  holder: { name: string; identity: 'FAYDA_VERIFIED' | 'BASIC' | 'PHONE_ONLY' };
  trust: { score: number | null; level: string; onTime: number; late: number; missed: number };
  ekubs: Array<{
    name: string;
    frequency: string;
    contribution: string;
    status: string;
    onTime: number;
    late: number;
    missed: number;
    paid: string;
    received: string;
  }>;
  totals: { ekubs: number; paid: string; received: string };
}

interface HistoryRow {
  name: string;
  frequency: string;
  contribution_amount: bigint;
  membership_status: string;
  on_time: bigint;
  late: bigint;
  missed: bigint;
  paid: bigint;
  received: bigint;
}

const IDENTITY: Record<KycLevel, CertificateSnapshot['holder']['identity']> = {
  L0_PHONE: 'PHONE_ONLY',
  L1_BASIC: 'BASIC',
  L2_VERIFIED: 'FAYDA_VERIFIED',
};

/**
 * A savings history certificate: a frozen statement of a member's contributions and payouts that
 * a bank, landlord or employer can check. The PDF carries a QR code to a public page that shows
 * the same figures, but only with the secret tag printed in that QR, so numbers cannot be guessed.
 */
@Injectable()
export class CertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly files: FilesService,
    private readonly audit: AuditService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
  ) {}

  async issue(principal: Principal, client: ClientInfo) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: principal.userId },
      include: { profile: true },
    });
    if (!user.profile) throw new AppError('PROFILE_INCOMPLETE', 'Add your full name first');
    const history = await this.history(principal.userId);
    if (!history.length) throw new AppError('NO_SAVINGS_HISTORY');
    const trust = (await trustForUsers(this.prisma, [principal.userId])).get(principal.userId)!;

    const now = this.clock.now();
    const number = `DE-${randomCode(10)}`;
    const money = (santim: bigint) => Money.ofSantim(santim).toDecimalString();
    const snapshot: CertificateSnapshot = {
      v: 1,
      number,
      issuedAt: now.toISOString(),
      holder: {
        name: [user.profile.givenName, user.profile.fatherName, user.profile.grandfatherName]
          .filter(Boolean)
          .join(' '),
        identity: IDENTITY[user.kycLevel],
      },
      trust: {
        score: trust.score,
        level: trust.level,
        onTime: trust.onTime,
        late: trust.late,
        missed: trust.missed,
      },
      ekubs: history.map((h) => ({
        name: h.name,
        frequency: h.frequency,
        contribution: money(h.contribution_amount),
        status: h.membership_status,
        onTime: Number(h.on_time),
        late: Number(h.late),
        missed: Number(h.missed),
        paid: money(h.paid),
        received: money(h.received),
      })),
      totals: {
        ekubs: history.length,
        paid: money(history.reduce((a, h) => a + h.paid, 0n)),
        received: money(history.reduce((a, h) => a + h.received, 0n)),
      },
    };
    const sha256 = createHash('sha256').update(canonicalJson(snapshot)).digest('hex');
    const pdf = await certificatePdf(snapshot, sha256, this.verifyUrl(number));
    const key = `certificate/${now.toISOString().slice(0, 7)}/${randomUUID()}.pdf`;
    await this.storage.write('private', key, pdf, 'application/pdf');

    const cert = await this.prisma.inTransaction(async (tx) => {
      const file = await tx.fileObject.create({
        data: {
          ownerId: principal.userId,
          purpose: 'CERTIFICATE',
          bucket: this.storage.bucketName('private'),
          objectKey: key,
          contentType: 'application/pdf',
          sizeBytes: pdf.length,
          sha256: createHash('sha256').update(pdf).digest('hex'),
          scanStatus: 'CLEAN', // generated by us from database rows
        },
      });
      const created = await tx.savingsCertificate.create({
        data: {
          number,
          userId: principal.userId,
          snapshot: snapshot as unknown as Prisma.InputJsonValue,
          sha256,
          fileId: file.id,
          issuedAt: now,
        },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'certificate.issued',
        resourceType: 'savings_certificate',
        resourceId: created.id,
        outcome: 'SUCCESS',
        changes: { number, ekubs: snapshot.totals.ekubs },
        ...clientAudit(client),
      });
      return created;
    });
    return this.view(cert);
  }

  async mine(principal: Principal) {
    const rows = await this.prisma.savingsCertificate.findMany({
      where: { userId: principal.userId },
      orderBy: { issuedAt: 'desc' },
      take: 50,
    });
    return rows.map((c) => this.view(c));
  }

  async documentUrl(principal: Principal, id: string, client: ClientInfo) {
    const cert = await this.owned(principal, id);
    const file = await this.prisma.fileObject.findUniqueOrThrow({ where: { id: cert.fileId! } });
    const link = await this.files.downloadUrl(file, `savings-certificate-${cert.number}.pdf`);
    await this.audit.recordStandalone({
      actorType: 'CUSTOMER',
      actorId: principal.userId,
      action: 'certificate.downloaded',
      resourceType: 'savings_certificate',
      resourceId: cert.id,
      outcome: 'SUCCESS',
      ...clientAudit(client),
    });
    return link;
  }

  /** The holder can withdraw a certificate (lost, or no longer accurate); checks then show it. */
  async revoke(principal: Principal, id: string, client: ClientInfo) {
    const cert = await this.owned(principal, id);
    if (cert.revokedAt) return this.view(cert);
    const updated = await this.prisma.inTransaction(async (tx) => {
      const row = await tx.savingsCertificate.update({
        where: { id },
        data: { revokedAt: this.clock.now() },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'certificate.revoked',
        resourceType: 'savings_certificate',
        resourceId: id,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
      return row;
    });
    return this.view(updated);
  }

  /** Public: what the certificate states, only for the tag printed in its QR code. */
  async verify(number: string, tag: string) {
    const cert = await this.prisma.savingsCertificate.findUnique({ where: { number } });
    if (!cert || !/^[0-9a-f]{16}$/.test(tag) || !safeEqualHex(tag, this.tag(number))) {
      throw new AppError('NOT_FOUND');
    }
    const snapshot = cert.snapshot as unknown as CertificateSnapshot;
    return {
      number: cert.number,
      status: cert.revokedAt ? ('REVOKED' as const) : ('VALID' as const),
      issuedAt: cert.issuedAt,
      revokedAt: cert.revokedAt,
      fingerprint: cert.sha256,
      holder: snapshot.holder,
      trust: snapshot.trust,
      ekubs: snapshot.ekubs,
      totals: snapshot.totals,
    };
  }

  // ----------------------------------------------------------------

  private async owned(principal: Principal, id: string): Promise<SavingsCertificate> {
    const cert = await this.prisma.savingsCertificate.findUnique({ where: { id } });
    if (!cert || cert.userId !== principal.userId) throw new AppError('NOT_FOUND');
    return cert;
  }

  private view(c: SavingsCertificate) {
    const snapshot = c.snapshot as unknown as CertificateSnapshot;
    return {
      id: c.id,
      number: c.number,
      issuedAt: c.issuedAt,
      revokedAt: c.revokedAt,
      fingerprint: c.sha256,
      verifyUrl: this.verifyUrl(c.number),
      totals: snapshot.totals,
    };
  }

  private tag(number: string): string {
    return hmacSha256Hex(this.config.hmacPepper, `certificate:${number}`).slice(0, 16);
  }

  private verifyUrl(number: string): string {
    const base = this.config.get('APP_PUBLIC_URL').replace(/\/$/, '');
    return `${base}/verify/${number}?t=${this.tag(number)}`;
  }

  /** Every Ekub where at least one contribution has come due, with what was paid and received. */
  private history(userId: string): Promise<HistoryRow[]> {
    return this.prisma.$queryRaw<HistoryRow[]>(Prisma.sql`
      SELECT g.name,
             rv.frequency::text AS frequency,
             rv.contribution_amount,
             m.status::text AS membership_status,
             count(o.id) FILTER (WHERE o.status = 'SETTLED' AND NOT o.is_late AND gc.id IS NULL) AS on_time,
             count(o.id) FILTER (WHERE ((o.status = 'SETTLED' AND o.is_late) OR o.status = 'OVERDUE') AND gc.id IS NULL) AS late,
             count(o.id) FILTER (WHERE o.status = 'DEFAULTED' OR gc.id IS NOT NULL) AS missed,
             coalesce(sum(o.amount_due) FILTER (WHERE o.status = 'SETTLED' AND gc.id IS NULL), 0)::bigint AS paid,
             (SELECT coalesce(sum(p.amount), 0)::bigint
                FROM payouts p
                JOIN payout_requests pr ON pr.id = p.payout_request_id
               WHERE pr.recipient_membership_id = m.id AND p.status = 'CONFIRMED') AS received
        FROM memberships m
        JOIN ekub_groups g ON g.id = m.group_id
        JOIN ekub_rules rv ON rv.id = g.current_rule_version_id
        JOIN contribution_obligations o
          ON o.membership_id = m.id AND o.status NOT IN ('SCHEDULED', 'CANCELLED', 'DUE', 'PROCESSING')
        LEFT JOIN guarantee_covers gc ON gc.obligation_id = o.id AND gc.status = 'EXECUTED'
       WHERE m.user_id = ${userId}::uuid
       GROUP BY m.id, g.name, rv.frequency, rv.contribution_amount, m.status, m.created_at
       ORDER BY m.created_at`);
  }
}

function randomCode(length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

const FREQUENCY: Record<string, string> = { DAILY: 'Daily', WEEKLY: 'Weekly', MONTHLY: 'Monthly' };
const IDENTITY_TEXT: Record<CertificateSnapshot['holder']['identity'], string> = {
  FAYDA_VERIFIED: 'Verified with a national ID (Fayda or passport) and face photos',
  BASIC: 'Basic ID check',
  PHONE_ONLY: 'Phone number only',
};
const TRUST_TEXT: Record<string, string> = {
  EXCELLENT: 'Excellent',
  GOOD: 'Good',
  FAIR: 'Fair',
  LOW: 'Low',
  NEW: 'New',
};

async function certificatePdf(s: CertificateSnapshot, sha256: string, verifyUrl: string): Promise<Buffer> {
  const w = await PdfWriter.create({
    title: `Savings history certificate ${s.number}`,
    subject: s.holder.name,
  });
  w.heading('Savings history certificate');
  w.paragraph(`No. ${s.number}`, { muted: true, gap: 2 });
  w.paragraph(`Issued ${s.issuedAt.slice(0, 10)}`, { muted: true });
  w.rule();

  w.row('Member', s.holder.name);
  w.row('Identity', IDENTITY_TEXT[s.holder.identity]);
  w.row(
    'Payment record',
    `${TRUST_TEXT[s.trust.level] ?? s.trust.level}${s.trust.score === null ? '' : ` (${s.trust.score} of 100)`}: ${s.trust.onTime} on time, ${s.trust.late} late, ${s.trust.missed} missed`,
  );
  w.row('Total saved', `${s.totals.paid} ETB in ${s.totals.ekubs} Ekub${s.totals.ekubs === 1 ? '' : 's'}`);
  w.row('Total received', `${s.totals.received} ETB`);
  w.rule();

  for (const e of s.ekubs) {
    w.paragraph(e.name, { bold: true, size: 11, gap: 2 });
    w.row('Contribution', `${e.contribution} ETB, ${FREQUENCY[e.frequency] ?? e.frequency}`);
    w.row('Rounds', `${e.onTime} on time, ${e.late} late, ${e.missed} missed`);
    w.row('Paid / received', `${e.paid} ETB / ${e.received} ETB`);
    w.paragraph('', { gap: 2 });
  }
  w.rule();

  w.qr(verifyUrl, 110, [
    'Scan to check this certificate.',
    'The page shows the same figures, and whether the member has withdrawn it.',
    verifyUrl,
  ]);
  w.paragraph(`Fingerprint (SHA-256): ${sha256}`, { muted: true, size: 8.5 });
  w.paragraph(
    'Figures come from the Digital Ekub records on the issue date: contributions confirmed by the organiser or the payment provider, and payouts confirmed by the member.',
    { muted: true, size: 8.5 },
  );
  return w.save();
}
