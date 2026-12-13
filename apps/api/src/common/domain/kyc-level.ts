import type { KycLevel } from '@prisma/client';

const RANK: Record<KycLevel, number> = { L0_PHONE: 0, L1_BASIC: 1, L2_VERIFIED: 2 };

export function kycAtLeast(actual: KycLevel, required: KycLevel): boolean {
  return RANK[actual] >= RANK[required];
}

/** Whole years between a date of birth and `at`, in calendar terms. */
export function ageInYears(dateOfBirth: Date, at: Date): number {
  let age = at.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const beforeBirthday =
    at.getUTCMonth() < dateOfBirth.getUTCMonth() ||
    (at.getUTCMonth() === dateOfBirth.getUTCMonth() && at.getUTCDate() < dateOfBirth.getUTCDate());
  if (beforeBirthday) age--;
  return age;
}
