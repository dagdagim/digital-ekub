import { Injectable, OnModuleInit } from '@nestjs/common';
import type { ApprovalRequest, CompanyAccount } from '@prisma/client';
import { isKnownProvider, isWallet } from '../../../common/domain/pay-to';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { maskPhone, PhoneNumber } from '../../../common/phone/phone-number';
import { hmacSha256Hex } from '../../../common/security/crypto';
import { FieldCipher } from '../../../common/security/field-cipher';
import { Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { COMPANY_ACCOUNT_AAD } from '../../ekub/application/receiving-accounts';
import { ApprovalsService } from '../../finance/application/approvals.service';

export interface NewCompanyAccount {
  providerCode: string;
  accountNumber: string;
  accountHolderName: string;
  reason: string;
}

/** Wallet numbers become E.164; bank numbers keep 8–20 digits. */
export function normaliseAccount(providerCode: string, raw: string): { identifier: string; masked: string } {
  if (!isKnownProvider(providerCode)) {
    throw new AppError('VALIDATION_FAILED', undefined, {}, [{ field: 'providerCode', code: 'INVALID' }]);
  }
  if (isWallet(providerCode)) {
    try {
      const e164 = PhoneNumber.parse(raw.trim()).e164;
      return { identifier: e164, masked: maskPhone(e164) };
    } catch {
      throw new AppError('VALIDATION_FAILED', 'A wallet needs an Ethiopian mobile number', {}, [
        { field: 'accountNumber', code: 'INVALID_PHONE_NUMBER' },
      ]);
    }
  }
  const digits = raw.replace(/[\s-]/g, '');
  if (!/^\d{8,20}$/.test(digits)) {
    throw new AppError('VALIDATION_FAILED', 'A bank account number has 8 to 20 digits', {}, [
      { field: 'accountNumber', code: 'INVALID' },
    ]);
  }
  return { identifier: digits, masked: `****${digits.slice(-4)}` };
}

/**
 * The company's receiving accounts for company-managed Ekubs, featured listings and subscriptions.
 * Maker-checker: one admin enters an account, a second approves it (COMPANY_ACCOUNT_ACTIVATION)
 * before any member sees it. Disabling is immediate, because it only makes the platform safer.
 * Numbers are envelope-encrypted; staff lists show them masked.
 */
@Injectable()
export class CompanyAccountsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly cipher: FieldCipher,
    private readonly approvals: ApprovalsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.approvals.register('COMPANY_ACCOUNT_ACTIVATION', {
      execute: (tx, a) => this.activate(tx, a),
      rejected: (tx, a) => this.rejected(tx, a),
    });
  }

  async list() {
    const rows = await this.prisma.companyAccount.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
    return rows.map(view);
  }

  async create(staff: Principal, input: NewCompanyAccount, client: ClientInfo) {
    const { identifier, masked } = normaliseAccount(input.providerCode, input.accountNumber);
    const name = input.accountHolderName.trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 200) {
      throw new AppError('VALIDATION_FAILED', undefined, {}, [
        { field: 'accountHolderName', code: 'LENGTH' },
      ]);
    }
    const hash = hmacSha256Hex(this.config.hmacPepper, `company:${input.providerCode}:${identifier}`);
    const id = await this.prisma.inTransaction(async (tx) => {
      const live = await tx.companyAccount.findFirst({
        where: { accountIdentifierHash: hash, status: { in: ['PENDING_APPROVAL', 'ACTIVE'] } },
      });
      if (live) throw new AppError('CONFLICT', 'This account is already entered');
      const row = await tx.companyAccount.create({
        data: {
          providerCode: input.providerCode,
          accountIdentifierEnc: this.cipher.encrypt(identifier, COMPANY_ACCOUNT_AAD),
          accountIdentifierHash: hash,
          accountIdentifierMasked: masked,
          accountHolderName: name,
          createdById: staff.userId,
        },
      });
      const approval = await this.approvals.create(tx, {
        type: 'COMPANY_ACCOUNT_ACTIVATION',
        targetType: 'company_account',
        targetId: row.id,
        // The hash binds the approval to exactly this number, never shown in clear to the approver.
        payload: {
          companyAccountId: row.id,
          providerCode: row.providerCode,
          accountMasked: masked,
          accountHolderName: name,
          accountHash: hash,
        },
        reason: input.reason,
        requestedById: staff.userId,
      });
      await tx.companyAccount.update({ where: { id: row.id }, data: { approvalRequestId: approval.id } });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'company_account.requested',
        resourceType: 'company_account',
        resourceId: row.id,
        outcome: 'SUCCESS',
        reason: input.reason,
        changes: { providerCode: row.providerCode, masked, approvalId: approval.id },
        ...clientAudit(client),
      });
      return row.id;
    });
    return view(await this.prisma.companyAccount.findUniqueOrThrow({ where: { id } }));
  }

  async disable(staff: Principal, id: string, reason: string, client: ClientInfo) {
    await this.prisma.inTransaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM company_accounts WHERE id = ${id}::uuid FOR UPDATE`;
      const row = await tx.companyAccount.findUnique({ where: { id } });
      if (!row) throw new AppError('NOT_FOUND');
      if (row.status === 'DISABLED' || row.status === 'REJECTED') return;
      await tx.companyAccount.update({
        where: { id },
        data: { status: 'DISABLED', disabledAt: this.clock.now() },
      });
      if (row.status === 'PENDING_APPROVAL' && row.approvalRequestId) {
        await tx.approvalRequest.updateMany({
          where: { id: row.approvalRequestId, status: 'PENDING' },
          data: { status: 'CANCELLED' },
        });
      }
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'company_account.disabled',
        resourceType: 'company_account',
        resourceId: id,
        outcome: 'SUCCESS',
        reason,
        changes: { from: row.status, to: 'DISABLED' },
        ...clientAudit(client),
      });
    });
    return view(await this.prisma.companyAccount.findUniqueOrThrow({ where: { id } }));
  }

  private async activate(tx: Tx, approval: ApprovalRequest) {
    const { companyAccountId, accountHash } = approval.payload as {
      companyAccountId: string;
      accountHash: string;
    };
    await tx.$queryRaw`SELECT id FROM company_accounts WHERE id = ${companyAccountId}::uuid FOR UPDATE`;
    const row = await tx.companyAccount.findUnique({ where: { id: companyAccountId } });
    if (!row || row.status !== 'PENDING_APPROVAL' || row.accountIdentifierHash !== accountHash) {
      throw new AppError('APPROVAL_STATE_INVALID', 'The account changed or is no longer waiting');
    }
    await tx.companyAccount.update({
      where: { id: row.id },
      data: { status: 'ACTIVE', activatedAt: this.clock.now() },
    });
    return { companyAccountId: row.id, status: 'ACTIVE' };
  }

  private async rejected(tx: Tx, approval: ApprovalRequest): Promise<void> {
    const { companyAccountId } = approval.payload as { companyAccountId: string };
    await tx.companyAccount.updateMany({
      where: { id: companyAccountId, status: 'PENDING_APPROVAL' },
      data: { status: 'REJECTED' },
    });
  }
}

function view(a: CompanyAccount) {
  return {
    id: a.id,
    providerCode: a.providerCode,
    accountMasked: a.accountIdentifierMasked,
    accountHolderName: a.accountHolderName,
    status: a.status,
    approvalRequestId: a.approvalRequestId,
    createdById: a.createdById,
    activatedAt: a.activatedAt,
    disabledAt: a.disabledAt,
    createdAt: a.createdAt,
  };
}
