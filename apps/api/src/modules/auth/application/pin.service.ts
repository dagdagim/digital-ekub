import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { AppError } from '../../../common/errors/app-error';

const ARGON2_OPTIONS: argon2.HashOptions = {
  type: argon2.argon2id,
  memoryCost: 64 * 1024, // 64 MiB
  timeCost: 3,
  parallelism: 1,
};

// Precomputed hash used to equalise timing when the account does not exist.
let dummyHash: Promise<string> | null = null;

const PIN_RE = /^\d{6}$/;

/** Hashing and strength rules for customer PINs and staff passwords (argon2id). */
@Injectable()
export class SecretHasher {
  hash(secret: string): Promise<string> {
    return argon2.hash(secret, ARGON2_OPTIONS);
  }

  async verify(hash: string | null | undefined, secret: string): Promise<boolean> {
    if (!hash) {
      dummyHash ??= argon2.hash('000000-dummy', ARGON2_OPTIONS);
      await argon2.verify(await dummyHash, secret).catch(() => false);
      return false;
    }
    return argon2.verify(hash, secret).catch(() => false);
  }

  needsRehash(hash: string): boolean {
    return argon2.needsRehash(hash, ARGON2_OPTIONS);
  }
}

/** Throws WEAK_PIN for guessable PINs. `dateOfBirth` adds DOB-derived patterns when known. */
export function assertStrongPin(pin: string, dateOfBirth?: Date | null): void {
  if (!PIN_RE.test(pin)) {
    throw new AppError('VALIDATION_FAILED', undefined, {}, [{ field: 'pin', code: 'PIN_FORMAT' }]);
  }
  const weak =
    /^(\d)\1{5}$/.test(pin) || // 111111
    isSequence(pin, 1) || // 123456
    isSequence(pin, -1) || // 654321
    /^(\d\d)\1\1$/.test(pin) || // 121212
    /^(\d{3})\1$/.test(pin) || // 123123
    COMMON_PINS.has(pin) ||
    (dateOfBirth ? dobPatterns(dateOfBirth).has(pin) : false);
  if (weak) throw new AppError('WEAK_PIN');
}

function isSequence(pin: string, step: 1 | -1): boolean {
  for (let i = 1; i < pin.length; i++) {
    if ((Number(pin[i - 1]) + step + 10) % 10 !== Number(pin[i])) return false;
  }
  return true;
}

function dobPatterns(d: Date): Set<string> {
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yy = String(d.getUTCFullYear()).slice(2);
  const yyyy = String(d.getUTCFullYear());
  return new Set([
    dd + mm + yy,
    mm + dd + yy,
    yy + mm + dd,
    dd + mm + yyyy.slice(0, 2),
    yyyy.slice(2) + mm + dd,
  ]);
}

const COMMON_PINS = new Set([
  '112233',
  '121212',
  '123321',
  '131313',
  '147258',
  '159753',
  '200000',
  '696969',
  '102030',
  '101010',
  '000123',
  '111222',
  '520520',
  '789456',
]);
