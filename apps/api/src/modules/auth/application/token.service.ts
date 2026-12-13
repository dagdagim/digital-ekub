import { Injectable } from '@nestjs/common';
import { createPrivateKey, createPublicKey, KeyObject } from 'node:crypto';
import { errors as joseErrors, jwtVerify, SignJWT } from 'jose';
import type { SessionAudience, UserKind } from '@prisma/client';
import { AppConfigService } from '../../../config/config.service';
import { AppError } from '../../../common/errors/app-error';
import { addSeconds, Clock } from '../../../common/time/clock';
import { audienceFromClaim, Principal, TOKEN_AUDIENCE } from '../domain/principal';

export interface AccessToken {
  accessToken: string;
  accessTokenExpiresAt: Date;
}

/**
 * Short-lived ES256 access tokens. Claims carry identifiers only — no PII,
 * no roles (permissions are resolved server-side per request).
 */
@Injectable()
export class TokenService {
  private readonly privateKey: KeyObject;
  private readonly publicKey: KeyObject;
  private readonly kid: string;
  private readonly issuer: string;
  private readonly ttl: number;

  constructor(
    config: AppConfigService,
    private readonly clock: Clock,
  ) {
    this.privateKey = createPrivateKey(config.jwtPrivateKeyPem);
    if (this.privateKey.asymmetricKeyType !== 'ec') throw new Error('JWT key must be an EC P-256 key');
    this.publicKey = createPublicKey(this.privateKey);
    this.kid = config.get('JWT_KEY_ID');
    this.issuer = config.get('JWT_ISSUER');
    this.ttl = config.get('ACCESS_TOKEN_TTL_SECONDS');
  }

  get accessTokenTtlSeconds(): number {
    return this.ttl;
  }

  async issue(p: {
    userId: string;
    sessionId: string;
    kind: UserKind;
    audience: SessionAudience;
  }): Promise<AccessToken> {
    const now = this.clock.now();
    const exp = addSeconds(now, this.ttl);
    const accessToken = await new SignJWT({ sid: p.sessionId, knd: p.kind })
      .setProtectedHeader({ alg: 'ES256', kid: this.kid, typ: 'at+jwt' })
      .setSubject(p.userId)
      .setIssuer(this.issuer)
      .setAudience(TOKEN_AUDIENCE[p.audience])
      .setIssuedAt(Math.floor(now.getTime() / 1000))
      .setExpirationTime(Math.floor(exp.getTime() / 1000))
      .sign(this.privateKey);
    return { accessToken, accessTokenExpiresAt: exp };
  }

  async verify(token: string): Promise<Principal> {
    try {
      const { payload, protectedHeader } = await jwtVerify(token, this.publicKey, {
        algorithms: ['ES256'],
        issuer: this.issuer,
        typ: 'at+jwt',
        currentDate: this.clock.now(),
      });
      if (protectedHeader.kid !== this.kid) throw new AppError('UNAUTHENTICATED');
      const aud = typeof payload.aud === 'string' ? audienceFromClaim(payload.aud) : null;
      const sid = payload.sid;
      const knd = payload.knd;
      if (
        !aud ||
        typeof payload.sub !== 'string' ||
        typeof sid !== 'string' ||
        (knd !== 'CUSTOMER' && knd !== 'STAFF')
      ) {
        throw new AppError('UNAUTHENTICATED');
      }
      return { userId: payload.sub, sessionId: sid, kind: knd, audience: aud };
    } catch (e) {
      if (e instanceof joseErrors.JWTExpired) throw new AppError('TOKEN_EXPIRED');
      throw new AppError('UNAUTHENTICATED');
    }
  }
}
