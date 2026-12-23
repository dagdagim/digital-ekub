import type { ArgumentsHost } from '@nestjs/common';
import { AppError } from './app-error';
import { ProblemDetailsFilter } from './problem-details.filter';

function send(err: unknown) {
  const out: { status?: number; body?: Record<string, unknown> } = {};
  const res = {
    setHeader: () => res,
    status: (s: number) => ((out.status = s), res),
    type: () => res,
    json: (b: Record<string, unknown>) => ((out.body = b), res),
  };
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ originalUrl: '/api/v1/x?y=1', id: 'req-1' }),
      getResponse: () => res,
    }),
  } as unknown as ArgumentsHost;
  new ProblemDetailsFilter().catch(err, host);
  return out;
}

describe('ProblemDetailsFilter', () => {
  it('keeps the HTTP status and code even when an error detail uses a reserved name', () => {
    const out = send(
      new AppError('SWAP_NOT_OPEN', undefined, { status: 'AWAITING_MEMBER', code: 'X', reason: 'Y' }),
    );
    expect(out.status).toBe(409);
    expect(out.body).toMatchObject({
      status: 409,
      code: 'SWAP_NOT_OPEN',
      reason: 'Y',
      instance: '/api/v1/x',
    });
  });
});
