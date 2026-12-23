import { Injectable } from '@nestjs/common';
import { hmacSha256Hex } from '../../../common/security/crypto';
import { AppConfigService } from '../../../config/config.service';

export const SIGNATURE_PROVIDER = Symbol('SIGNATURE_PROVIDER');

export interface SealInput {
  signatureId: string;
  signerUserId: string;
  /** SHA-256 of the signed PDF. */
  documentSha256: string;
  signedAt: Date;
}

/**
 * Seals a signed agreement. The built-in provider keeps a keyed hash (HMAC) of the document, so
 * the platform can later show a PDF was not changed. A licensed e-signature or certificate
 * provider can replace it behind this port without touching the signing flow.
 */
export interface SignatureProvider {
  readonly name: string;
  seal(input: SealInput): Promise<{ reference: string }>;
  verify(input: SealInput, reference: string): Promise<boolean>;
}

@Injectable()
export class InternalSignatureProvider implements SignatureProvider {
  readonly name = 'INTERNAL';

  constructor(private readonly config: AppConfigService) {}

  async seal(input: SealInput) {
    return { reference: `INT1-${this.mac(input)}` };
  }

  async verify(input: SealInput, reference: string) {
    return reference === `INT1-${this.mac(input)}`;
  }

  private mac(i: SealInput): string {
    return hmacSha256Hex(
      this.config.hmacPepper,
      `agreement-seal:${i.signatureId}:${i.signerUserId}:${i.documentSha256}:${i.signedAt.toISOString()}`,
    );
  }
}
