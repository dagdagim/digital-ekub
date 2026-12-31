import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { Money } from '../../../common/money/money';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { ADDIS_ABABA_TZ, Clock } from '../../../common/time/clock';
import { PlatformAccount } from '../../ledger/domain/accounts';

export type EarningsPeriod = 'day' | 'week' | 'month';

/** Revenue sources as the dashboard names them, by ledger account. */
export const EARNING_SOURCES = {
  [PlatformAccount.SERVICE_FEES]: 'SERVICE_FEES',
  [PlatformAccount.SUBSCRIPTIONS]: 'SUBSCRIPTIONS',
  [PlatformAccount.LATE_FEE_SHARE]: 'LATE_FEE_SHARE',
  [PlatformAccount.FEATURED_LISTINGS]: 'FEATURED_LISTINGS',
} as const;
export type EarningSource = (typeof EARNING_SOURCES)[keyof typeof EARNING_SOURCES];

const MAX_BUCKETS = { day: 366, week: 260, month: 120 };
/** Days shown when no first day is given: a month by day, a quarter by week, a year by month. */
const DEFAULT_DAYS = { day: 30, week: 84, month: 365 };

const addisDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: ADDIS_ABABA_TZ }).format(d);

/**
 * Platform earnings by day, week or month and by source, straight from the ledger: credits to the
 * revenue accounts less any debits (reversals). The guarantee fund is reported beside it, since it
 * is members' protection, not revenue. Accounting dates are Addis Ababa dates.
 */
@Injectable()
export class EarningsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  /** Every part is optional, so the page opens on the last 30 days, by day. */
  async report(query: { period?: EarningsPeriod; from?: string; to?: string }) {
    const period = query.period ?? 'day';
    const to = query.to ?? addisDate(this.clock.now());
    const from =
      query.from ?? addisDate(new Date(Date.parse(`${to}T12:00:00Z`) - (DEFAULT_DAYS[period] - 1) * 86_400_000));
    return this.between({ period, from, to });
  }

  private async between(q: { period: EarningsPeriod; from: string; to: string }) {
    const from = new Date(`${q.from}T00:00:00Z`);
    const to = new Date(`${q.to}T00:00:00Z`);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) {
      throw new AppError('VALIDATION_FAILED', 'Choose a valid date range', {}, [
        { field: 'to', code: 'BEFORE_FROM' },
      ]);
    }
    const days = (to.getTime() - from.getTime()) / 86_400_000 + 1;
    const buckets = q.period === 'day' ? days : q.period === 'week' ? days / 7 : days / 30;
    if (buckets > MAX_BUCKETS[q.period]) {
      throw new AppError('VALIDATION_FAILED', 'That range is too long for this view', {}, [
        { field: 'from', code: 'RANGE_TOO_LONG' },
      ]);
    }
    const codes = [...Object.keys(EARNING_SOURCES), PlatformAccount.GUARANTEE_FUND];
    const rows = await this.prisma.$queryRaw<Array<{ bucket: Date; code: string; net: bigint }>>`
      SELECT date_trunc(${q.period}, t.effective_date)::date AS bucket,
             a.code,
             SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE -e.amount END)::bigint AS net
        FROM ledger_entries e
        JOIN ledger_accounts a ON a.id = e.account_id
        JOIN ledger_transactions t ON t.id = e.transaction_id
       WHERE a.code IN (${Prisma.join(codes)})
         AND t.effective_date BETWEEN ${from}::date AND ${to}::date
       GROUP BY 1, 2
       ORDER BY 1`;

    const byBucket = new Map<string, { sources: Record<EarningSource, bigint>; guaranteeFund: bigint }>();
    const empty = () => ({
      sources: { SERVICE_FEES: 0n, SUBSCRIPTIONS: 0n, LATE_FEE_SHARE: 0n, FEATURED_LISTINGS: 0n },
      guaranteeFund: 0n,
    });
    for (const r of rows) {
      const key = r.bucket.toISOString().slice(0, 10);
      const b = byBucket.get(key) ?? empty();
      if (r.code === PlatformAccount.GUARANTEE_FUND) b.guaranteeFund += r.net;
      else b.sources[EARNING_SOURCES[r.code as keyof typeof EARNING_SOURCES]] += r.net;
      byBucket.set(key, b);
    }
    const totals = empty();
    const series = [...byBucket.entries()].map(([start, b]) => {
      let total = 0n;
      for (const [k, v] of Object.entries(b.sources) as Array<[EarningSource, bigint]>) {
        totals.sources[k] += v;
        total += v;
      }
      totals.guaranteeFund += b.guaranteeFund;
      return {
        start,
        total: money(total),
        bySource: mapMoney(b.sources),
        guaranteeFundIn: money(b.guaranteeFund),
      };
    });
    const grand = Object.values(totals.sources).reduce((a, b) => a + b, 0n);
    return {
      period: q.period,
      from: q.from,
      to: q.to,
      total: money(grand),
      bySource: mapMoney(totals.sources),
      guaranteeFundIn: money(totals.guaranteeFund),
      series,
    };
  }
}

const money = (v: bigint) => Money.ofSantim(v).toJSON();
const mapMoney = (r: Record<EarningSource, bigint>) =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [k, money(v)])) as Record<
    EarningSource,
    ReturnType<typeof money>
  >;
