import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { AppConfigService } from '../../config/config.service';

const VERSION = 1;

/**
 * Field-level encryption (AES-256-GCM) for restricted data: TOTP secrets, ID numbers,
 * payout account numbers, and ID photos and face scans in object storage. Layout: [version:1][iv:12][tag:16][ciphertext].
 * Production replaces the static key with a KMS-wrapped data key (docs/10 §6); the
 * version byte allows rotation without rewriting old rows at once.
 */
@Injectable()
export class FieldCipher {
  private readonly key: Buffer;

  constructor(config: AppConfigService) {
    this.key = config.fieldEncryptionKey;
  }

  encrypt(plaintext: string, aad: string): Uint8Array<ArrayBuffer> {
    return this.encryptBytes(Buffer.from(plaintext, 'utf8'), aad);
  }

  decrypt(blob: Uint8Array, aad: string): string {
    return this.decryptBytes(blob, aad).toString('utf8');
  }

  /** Same layout for whole files (ID photos, face scans) kept in object storage. */
  encryptBytes(plaintext: Uint8Array, aad: string): Uint8Array<ArrayBuffer> {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(aad));
    const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    return new Uint8Array(Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), ct]));
  }

  decryptBytes(blob: Uint8Array, aad: string): Buffer {
    const buf = Buffer.from(blob);
    if (buf[0] !== VERSION) throw new Error('Unsupported ciphertext version');
    const decipher = createDecipheriv('aes-256-gcm', this.key, buf.subarray(1, 13));
    decipher.setAAD(Buffer.from(aad));
    decipher.setAuthTag(buf.subarray(13, 29));
    return Buffer.concat([decipher.update(buf.subarray(29)), decipher.final()]);
  }
}
