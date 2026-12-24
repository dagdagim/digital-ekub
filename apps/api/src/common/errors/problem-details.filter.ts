import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as Sentry from '@sentry/node';
import type { Request, Response } from 'express';
import { AppConfigService } from '../../config/config.service';
import { AppError, FieldError } from './app-error';
import { ErrorCode, ErrorCodes } from './error-codes';
import { notFoundPage, wantsNotFoundPage } from './not-found-page';

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: ErrorCode;
  detail?: string;
  instance?: string;
  requestId?: string;
  errors?: FieldError[];
  [extension: string]: unknown;
}

const TYPE_BASE = 'https://docs.digitalekub.et/errors/';

/** Members of the problem document an error's extensions may never overwrite. */
const RESERVED = new Set(['type', 'title', 'status', 'code', 'detail', 'instance', 'requestId', 'errors']);

export function toProblem(code: ErrorCode, init: Partial<ProblemDetails> = {}): ProblemDetails {
  const def = ErrorCodes[code];
  return {
    type: TYPE_BASE + code.toLowerCase().replace(/_/g, '-'),
    title: def.title,
    status: def.status,
    code,
    ...init,
  };
}

/** Maps every thrown error to application/problem+json. Never leaks internals on 5xx. */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ProblemDetails');

  constructor(@Optional() private readonly config?: AppConfigService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { id?: string }>();
    const res = ctx.getResponse<Response>();
    const problem = this.map(exception);
    problem.instance = req.originalUrl?.split('?')[0];
    problem.requestId = typeof req.id === 'string' ? req.id : undefined;

    if (problem.status >= 500) {
      this.logger.error({ err: exception, requestId: problem.requestId }, 'unhandled error');
      Sentry.captureException(exception);
    }
    if (problem.status === 429 && typeof problem.retryAfterSeconds === 'number') {
      res.setHeader('Retry-After', String(problem.retryAfterSeconds));
    }
    if (problem.status === 404 && wantsNotFoundPage(req, problem.instance ?? '/')) {
      const page = notFoundPage({
        homeUrl: this.config?.get('APP_PUBLIC_URL') ?? 'http://localhost:3200',
        path: problem.instance ?? '/',
        host: typeof req.headers?.host === 'string' ? req.headers.host : undefined,
        requestId: problem.requestId,
      });
      res.status(404).set(page.headers).type('html').send(page.html);
      return;
    }
    res.status(problem.status).type('application/problem+json').json(problem);
  }

  private map(exception: unknown): ProblemDetails {
    if (exception instanceof AppError) {
      const extensions = Object.fromEntries(
        Object.entries(exception.extensions ?? {}).filter(([k]) => !RESERVED.has(k)),
      );
      return toProblem(exception.code, {
        ...extensions,
        detail: exception.detail,
        errors: exception.errors,
      });
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') return toProblem('CONFLICT', { detail: 'Resource already exists' });
      if (exception.code === 'P2025') return toProblem('NOT_FOUND');
      return toProblem('INTERNAL_ERROR');
    }

    // body-parser errors (raised before routing).
    const parserType = (exception as { type?: unknown } | null)?.type;
    if (parserType === 'entity.too.large') return toProblem('PAYLOAD_TOO_LARGE');
    if (parserType === 'entity.parse.failed')
      return toProblem('VALIDATION_FAILED', { detail: 'Malformed JSON body' });

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (status === HttpStatus.BAD_REQUEST) {
        const messages =
          typeof body === 'object' && body !== null && Array.isArray((body as { message?: unknown }).message)
            ? ((body as { message: unknown[] }).message as unknown[])
            : [];
        const errors = messages.filter(isFieldError);
        return toProblem('VALIDATION_FAILED', { errors: errors.length ? errors : undefined });
      }
      if (status === HttpStatus.NOT_FOUND) return toProblem('NOT_FOUND');
      if (status === HttpStatus.UNAUTHORIZED) return toProblem('UNAUTHENTICATED');
      if (status === HttpStatus.FORBIDDEN) return toProblem('FORBIDDEN');
      if (status === HttpStatus.PAYLOAD_TOO_LARGE) return toProblem('PAYLOAD_TOO_LARGE');
      if (status === HttpStatus.TOO_MANY_REQUESTS) return toProblem('RATE_LIMITED');
      if (status < 500) return toProblem('BUSINESS_RULE_VIOLATION');
    }

    return toProblem('INTERNAL_ERROR');
  }
}

function isFieldError(v: unknown): v is FieldError {
  return typeof v === 'object' && v !== null && 'field' in v && 'code' in v;
}
