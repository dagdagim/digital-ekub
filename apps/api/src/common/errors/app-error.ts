import { ErrorCode, ErrorCodes } from './error-codes';

export interface FieldError {
  field: string;
  code: string;
  message?: string;
}

/**
 * The only error type business code throws for expected failures.
 * Mapped to RFC 9457 problem details by ProblemDetailsFilter.
 */
export class AppError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    readonly detail?: string,
    /** Extra, client-safe members (e.g. attemptsRemaining, retryAt). Never secrets. */
    readonly extensions: Record<string, unknown> = {},
    readonly errors?: FieldError[],
  ) {
    super(detail ?? ErrorCodes[code].title);
    this.name = 'AppError';
    this.status = ErrorCodes[code].status;
  }
}

/** Thrown for impossible states; maps to 500 and alerts. */
export class InvariantViolation extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvariantViolation';
  }
}
