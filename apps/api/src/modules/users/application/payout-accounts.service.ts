import { Injectable } from '@nestjs/common';
import type { NameMatchStatus, PayoutAccount } from '@prisma/client';
import { kycAtLeast } from '../../../common/domain/kyc-level';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { maskPhone, PhoneNumber } from '../../../common/phone/phone-number';
import { hmacSha256Hex } from '../../../common/security/crypto';
import { FieldCipher } from '../../../common/security/field-cipher';
import { addHours, Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';

/** Mobile-money wallets are identified by the holder's Ethiopian phone number. */
export const WALLET_PROVIDERS = ['TELEBIRR', 'MPESA_ET', 'CBE_BIRR'] as const;
const BANK_PROVIDER = /^BANK:[A-Z0-9_]{2,20}$/;

export interface AddPayoutAccountInput {
  providerCode: string;
  accountIdentifier: string;
  accountHolderName: string;
  makeDefault: boolean;
}

export interface PayoutAccountView {
  id: string;
  providerCode: string;
  accountIdentifierMasked: string;
  accountHolderName: string;
  nameMatchStatus: NameMatchStatus;
  status: string;
  cooldownUntil: Date | null;
  isDefault: boolean;
  createdAt: Date;
}

export const payoutAad = (userId: string) => `payout:${userId}`;

@Injectable()
export class PayoutAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly clock: Clock,
    private readonly cipher: FieldCipher,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  /** The full number of one of the person's own saved accounts, to ask that wallet for a payment. */
  async ownNumber(userId: string, accountId: string): Promise<{ providerCode: string; number: string }> {
    const acc = await this.prisma.payoutAccount.findFirst({
      where: { id: accountId, userId, disabledAt: null },
    });
    if (!acc) {
      throw new AppError('VALIDATION_FAILED', 'Choose one of your own saved accounts', {}, [
        { field: 'payoutAccountId', code: 'NOT_FOUND', message: 'Saved account: choose one of your own' },
      ]);
    }
    return {
      providerCode: acc.providerCode,
      number: this.cipher.decrypt(acc.accountIdentifierEnc, payoutAad(userId)),
    };
  }

  async list(userId: string): Promise<PayoutAccountView[]> {
    const rows = await this.prisma.payoutAccount.findMany({
      where: { userId, disabledAt: null },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(view);
  }

  async add(
    principal: Principal,
    input: AddPayoutAccountInput,
    client: ClientInfo,
  ): Promise<PayoutAccountView> {
    const { identifier, masked } = this.normalise(input.providerCode, input.accountIdentifier);
    const hash = hmacSha256Hex(this.config.hmacPepper, `payout:${input.providerCode}:${identifier}`);
    const now = this.clock.now();

    const account = await this.prisma.inTransaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${principal.userId}::uuid FOR UPDATE`;
      const user = await tx.user.findUniqueOrThrow({
        where: { id: principal.userId },
        include: { profile: true },
      });
      const existing = await tx.payoutAccount.findMany({ where: { userId: user.id, disabledAt: null } });
      if (existing.some((a) => a.accountIdentifierHash === hash)) {
        throw new AppError('CONFLICT', 'This payout account is already registered');
      }
      if (existing.length >= this.config.get('PAYOUT_ACCOUNT_MAX'))
        throw new AppError('PAYOUT_ACCOUNT_LIMIT');

      const nameMatch: NameMatchStatus =
        kycAtLeast(user.kycLevel, 'L2_VERIFIED') && user.profile
          ? namesMatch(input.accountHolderName, [user.profile.givenName, user.profile.fatherName])
            ? 'MATCHED'
            : 'MISMATCH'
          : 'UNVERIFIED';
      const makeDefault = input.makeDefault || existing.length === 0;
      if (makeDefault) {
        await tx.payoutAccount.updateMany({
          where: { userId: user.id, isDefault: true },
          data: { isDefault: false },
        });
      }
      const created = await tx.payoutAccount.create({
        data: {
          userId: user.id,
          providerCode: input.providerCode,
          accountIdentifierEnc: this.cipher.encrypt(identifier, payoutAad(user.id)),
          accountIdentifierHash: hash,
          accountIdentifierMasked: masked,
          accountHolderName: input.accountHolderName.trim(),
          nameMatchStatus: nameMatch,
          status: 'PENDING_COOLDOWN',
          cooldownUntil: addHours(now, this.config.get('PAYOUT_ACCOUNT_COOLDOWN_HOURS')),
          isDefault: makeDefault,
        },
      });
      // The same wallet/account on another person's profile is a fraud signal (mule accounts).
      const elsewhere = await tx.payoutAccount.count({
        where: { accountIdentifierHash: hash, userId: { not: user.id }, disabledAt: null },
      });
      if (elsewhere > 0 || nameMatch === 'MISMATCH') {
        await tx.riskEvent.create({
          data: {
            type: elsewhere > 0 ? 'DUPLICATE_PAYOUT_ACCOUNT' : 'PAYOUT_NAME_MISMATCH',
            severity: elsewhere > 0 ? 'HIGH' : 'MEDIUM',
            subjectUserId: user.id,
            details: { payoutAccountId: created.id, otherUsers: elsewhere },
          },
        });
      }
      await this.outbox.add(tx, {
        aggregateType: 'user',
        aggregateId: user.id,
        eventType: 'security.alert',
        payload: { userId: user.id, template: 'SECURITY_PAYOUT_ACCOUNT_ADDED' },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: user.id,
        action: 'payout_account.added',
        resourceType: 'payout_account',
        resourceId: created.id,
        outcome: 'SUCCESS',
        changes: { providerCode: input.providerCode, masked, nameMatch },
        ...clientAudit(client),
      });
      return created;
    });
    return view(account);
  }

  async remove(principal: Principal, id: string, client: ClientInfo): Promise<void> {
    await this.prisma.inTransaction(async (tx) => {
      const updated = await tx.payoutAccount.updateMany({
        where: { id, userId: principal.userId, disabledAt: null },
        data: { status: 'DISABLED', disabledAt: this.clock.now(), isDefault: false },
      });
      if (updated.count !== 1) throw new AppError('NOT_FOUND');
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'payout_account.disabled',
        resourceType: 'payout_account',
        resourceId: id,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
    });
  }

  /** Maintenance tick: accounts whose cooldown elapsed become usable. */
  async activateCooledDown(): Promise<number> {
    const res = await this.prisma.payoutAccount.updateMany({
      where: { status: 'PENDING_COOLDOWN', cooldownUntil: { lte: this.clock.now() }, disabledAt: null },
      data: { status: 'ACTIVE' },
    });
    return res.count;
  }

  private normalise(providerCode: string, raw: string): { identifier: string; masked: string } {
    if ((WALLET_PROVIDERS as readonly string[]).includes(providerCode)) {
      const phone = PhoneNumber.parse(raw, this.config.get('PHONE_ALLOWED_PREFIXES'));
      return { identifier: phone.e164, masked: maskPhone(phone.e164) };
    }
    if (BANK_PROVIDER.test(providerCode)) {
      const digits = raw.replace(/[\s-]/g, '');
      if (!/^\d{8,20}$/.test(digits)) {
        throw new AppError('VALIDATION_FAILED', 'Invalid account number', {}, [
          { field: 'accountIdentifier', code: 'INVALID' },
        ]);
      }
      return { identifier: digits, masked: `****${digits.slice(-4)}` };
    }
    throw new AppError('PAYOUT_PROVIDER_UNSUPPORTED');
  }
}

/** Holder name must contain the verified given and father names (case/spacing-insensitive). */
export function namesMatch(holder: string, legal: string[]): boolean {
  const norm = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  const tokens = new Set(norm(holder).split(' '));
  return legal.every((name) =>
    norm(name)
      .split(' ')
      .every((t) => tokens.has(t)),
  );
}

function view(a: PayoutAccount): PayoutAccountView {
  return {
    id: a.id,
    providerCode: a.providerCode,
    accountIdentifierMasked: a.accountIdentifierMasked,
    accountHolderName: a.accountHolderName,
    nameMatchStatus: a.nameMatchStatus,
    status: a.status,
    cooldownUntil: a.cooldownUntil,
    isDefault: a.isDefault,
    createdAt: a.createdAt,
  };
}
