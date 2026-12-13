import {
  applyDecorators,
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  NestInterceptor,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiExtension, ApiHeader } from '@nestjs/swagger';
import { IdempotencyKey, Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { from, lastValueFrom, Observable } from 'rxjs';
import { AppError } from '../errors/app-error';
import { PrismaService } from '../persistence/prisma.service';
import { canonicalJson, sha256Hex } from '../security/crypto';
import { addHours, addSeconds, Clock } from '../time/clock';
import type { Principal } from '../../modules/auth/domain/principal';

const IDEMPOTENT = 'idempotent';
/** Marks a money-moving or otherwise non-repeatable POST. Requires an Idempotency-Key header. */
export const Idempotent = () =>
  applyDecorators(
    SetMetadata(IDEMPOTENT, true),
    ApiExtension('x-idempotent', true),
    ApiHeader({
      name: 'Idempotency-Key',
      required: true,
      description: '16–100 characters [A-Za-z0-9-]; reuse it when retrying',
    }),
  );

const KEY_RE = /^[A-Za-z0-9-]{16,100}$/;
const LOCK_SECONDS = 60;
const RETENTION_HOURS = 24;

/**
 * Stores the first response for (principal, key) and replays it for identical retries.
 * - same key + different body → 409 IDEMPOTENCY_KEY_REUSED
 * - same key while first request still running → 409 REQUEST_IN_PROGRESS
 * - 5xx responses are not stored, so the client may retry with the same key.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (!this.reflector.get<boolean>(IDEMPOTENT, context.getHandler())) return next.handle();
    return from(this.handle(context, next));
  }

  private async handle(context: ExecutionContext, next: CallHandler): Promise<unknown> {
    const req = context.switchToHttp().getRequest<Request & { principal?: Principal }>();
    const res = context.switchToHttp().getResponse<Response>();
    const key = req.headers['idempotency-key'];
    if (typeof key !== 'string' || !KEY_RE.test(key)) throw new AppError('IDEMPOTENCY_KEY_REQUIRED');

    const scope = req.principal ? `user:${req.principal.userId}` : `ip:${req.ip ?? 'unknown'}`;
    const path = (req.route?.path as string | undefined) ?? req.path;
    const requestHash = sha256Hex(
      canonicalJson({ m: req.method, p: req.originalUrl.split('?')[0], b: req.body ?? null }),
    );
    const now = this.clock.now();

    const existing = await this.claim(scope, key, req.method, path, requestHash, now);
    if (existing) {
      if (existing.requestHash !== requestHash) throw new AppError('IDEMPOTENCY_KEY_REUSED');
      if (existing.state === 'COMPLETED') {
        res.status(existing.responseStatus ?? 200);
        res.setHeader('Idempotent-Replayed', 'true');
        return existing.responseBody;
      }
      throw new AppError('REQUEST_IN_PROGRESS');
    }

    try {
      const body = await lastValueFrom(next.handle(), { defaultValue: undefined });
      await this.complete(scope, key, res.statusCode, body);
      return body;
    } catch (err) {
      const status =
        err instanceof AppError ? err.status : err instanceof HttpException ? err.getStatus() : 500;
      if (status >= 500 || status === 409 || status === 429) {
        // Retryable: release the key.
        await this.prisma.idempotencyKey.deleteMany({ where: { scope, key } });
      } else {
        await this.prisma.idempotencyKey.updateMany({
          where: { scope, key },
          data: { state: 'FAILED', responseStatus: status },
        });
      }
      throw err;
    }
  }

  /** Inserts IN_PROGRESS; returns the existing row if the key is already taken and still valid. */
  private async claim(
    scope: string,
    key: string,
    method: string,
    path: string,
    requestHash: string,
    now: Date,
  ): Promise<IdempotencyKey | null> {
    try {
      await this.prisma.idempotencyKey.create({
        data: {
          scope,
          key,
          method,
          path,
          requestHash,
          state: 'IN_PROGRESS',
          lockedUntil: addSeconds(now, LOCK_SECONDS),
          expiresAt: addHours(now, RETENTION_HOURS),
        },
      });
      return null;
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
    }
    const row = await this.prisma.idempotencyKey.findUnique({ where: { scope_key: { scope, key } } });
    if (!row) return this.claim(scope, key, method, path, requestHash, now);
    const stale =
      row.expiresAt < now || row.state === 'FAILED' || (row.state === 'IN_PROGRESS' && row.lockedUntil < now);
    if (stale && row.requestHash === requestHash) {
      // Take over an expired/failed/abandoned key atomically.
      const taken = await this.prisma.idempotencyKey.updateMany({
        where: { id: row.id, state: row.state, lockedUntil: row.lockedUntil },
        data: {
          state: 'IN_PROGRESS',
          lockedUntil: addSeconds(now, LOCK_SECONDS),
          expiresAt: addHours(now, RETENTION_HOURS),
        },
      });
      if (taken.count === 1) return null;
    }
    return row;
  }

  private async complete(scope: string, key: string, status: number, body: unknown): Promise<void> {
    await this.prisma.idempotencyKey.update({
      where: { scope_key: { scope, key } },
      data: {
        state: 'COMPLETED',
        responseStatus: status,
        responseBody: (body === undefined
          ? Prisma.JsonNull
          : JSON.parse(JSON.stringify(body))) as Prisma.InputJsonValue,
      },
    });
  }
}
