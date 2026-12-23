import { Injectable } from '@nestjs/common';
import type { ContributionCollector } from '@prisma/client';
import type { PayTo, ReceivingAccount } from '../../../common/domain/pay-to';
import { AppError } from '../../../common/errors/app-error';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { FieldCipher } from '../../../common/security/field-cipher';

/** Associated data that binds a company account's ciphertext to its purpose. */
export const COMPANY_ACCOUNT_AAD = 'company-account';
const payoutAad = (userId: string) => `payout:${userId}`;

type Db = Tx | PrismaService;

/**
 * Where members send money in a manual-payment Ekub. Account numbers are stored encrypted
 * (organizer: `payout_accounts`, company: `company_accounts`) and decrypted only here, for a member
 * who is about to pay.
 */
@Injectable()
export class ReceivingAccounts {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: FieldCipher,
  ) {}

  /**
   * Turns `{ payoutAccountId }` into the rules' snapshot. The account must be the organizer's own
   * and ACTIVE, i.e. past the waiting period that protects against a hijacked account.
   */
  async resolvePayTo(
    db: Db,
    organizerId: string,
    input: { payoutAccountId: string } | null | undefined,
  ): Promise<PayTo | null | undefined> {
    if (input === undefined || input === null) return input;
    const acc = await db.payoutAccount.findFirst({
      where: { id: input.payoutAccountId, userId: organizerId, disabledAt: null },
    });
    if (!acc) {
      throw new AppError('VALIDATION_FAILED', 'Choose one of your own payout accounts', {}, [
        { field: 'rules.payTo.payoutAccountId', code: 'NOT_FOUND' },
      ]);
    }
    if (acc.status !== 'ACTIVE') {
      throw new AppError('VALIDATION_FAILED', 'This payout account is still in its waiting period', {}, [
        { field: 'rules.payTo.payoutAccountId', code: 'NOT_ACTIVE' },
      ]);
    }
    return {
      payoutAccountId: acc.id,
      providerCode: acc.providerCode,
      accountMasked: acc.accountIdentifierMasked,
      accountName: acc.accountHolderName,
    };
  }

  async companyAccountActive(db: Db = this.prisma): Promise<boolean> {
    return (await db.companyAccount.count({ where: { status: 'ACTIVE' } })) > 0;
  }

  /** The accounts a member of this Ekub may transfer to, full numbers included. */
  async forCollector(
    collector: ContributionCollector,
    payTo: PayTo | null | undefined,
    db: Db = this.prisma,
  ): Promise<ReceivingAccount[]> {
    if (collector === 'ORGANIZER' && payTo) {
      const acc = await db.payoutAccount.findFirst({
        where: { id: payTo.payoutAccountId, disabledAt: null },
      });
      if (!acc) return [];
      return [
        {
          owner: 'ORGANIZER',
          id: acc.id,
          providerCode: acc.providerCode,
          accountNumber: this.cipher.decrypt(acc.accountIdentifierEnc, payoutAad(acc.userId)),
          accountName: acc.accountHolderName,
        },
      ];
    }
    if (collector === 'COMPANY') {
      const rows = await db.companyAccount.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { activatedAt: 'asc' },
      });
      return rows.map((a) => ({
        owner: 'COMPANY' as const,
        id: a.id,
        providerCode: a.providerCode,
        accountNumber: this.cipher.decrypt(a.accountIdentifierEnc, COMPANY_ACCOUNT_AAD),
        accountName: a.accountHolderName,
      }));
    }
    return [];
  }
}
