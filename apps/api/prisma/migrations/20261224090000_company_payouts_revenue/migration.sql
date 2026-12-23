-- Company-managed payouts, platform revenue and the guarantee fund.
ALTER TYPE "LedgerTransactionType" ADD VALUE 'COMPANY_DEPOSIT';
ALTER TYPE "LedgerTransactionType" ADD VALUE 'COMPANY_PAYOUT';
ALTER TYPE "LedgerTransactionType" ADD VALUE 'FEATURED_LISTING_PAYMENT';
ALTER TYPE "LedgerTransactionType" ADD VALUE 'SUBSCRIPTION_MANUAL_PAYMENT';
ALTER TYPE "LedgerTransactionType" ADD VALUE 'GUARANTEE_COVER';
ALTER TYPE "ApprovalRequestType" ADD VALUE 'COMPANY_PAYOUT';
ALTER TYPE "ApprovalRequestType" ADD VALUE 'GUARANTEE_COVER';
