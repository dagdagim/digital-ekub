import type { ArgumentsHost } from '@nestjs/common';
import { NotFoundException } from '@nestjs/common';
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

describe('ProblemDetailsFilter, a browser at an unknown address', () => {
  const config = { get: () => 'https://digital-ekub-web.vercel.app' };

  function open(url: string, accept: string, method = 'GET') {
    const out: { status?: number; type?: string; headers?: Record<string, string>; html?: string; body?: unknown } = {};
    const res = {
      setHeader: () => res,
      set: (h: Record<string, string>) => ((out.headers = h), res),
      status: (s: number) => ((out.status = s), res),
      type: (t: string) => ((out.type = t), res),
      json: (b: unknown) => ((out.body = b), res),
      send: (h: string) => ((out.html = h), res),
    };
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ originalUrl: url, id: 'req-9', method, headers: { accept, host: 'digital-ekub-api.vercel.app' } }),
        getResponse: () => res,
      }),
    } as unknown as ArgumentsHost;
    new ProblemDetailsFilter(config as never).catch(new NotFoundException(), host);
    return out;
  }

  const BROWSER = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8';

  it('gets a page, not JSON, with a strict policy and a way back to the website', () => {
    const out = open('/', BROWSER);
    expect(out.status).toBe(404);
    expect(out.type).toBe('html');
    expect(out.body).toBeUndefined();
    expect(out.html).toContain('This address isn’t in the book.');
    expect(out.html).toContain('href="https://digital-ekub-web.vercel.app/"');
    expect(out.html).toContain('req-9');
    expect(out.html).toContain('<span>digital-ekub-api.vercel.app/</span>');
    expect(out.html).not.toMatch(/<script/i);
    expect(out.headers?.['Content-Security-Policy']).toMatch(/^default-src 'none'; style-src 'sha256-[A-Za-z0-9+/=]+'/);
    expect(out.headers?.['Cache-Control']).toBe('no-store');
  });

  it('shows the address it was asked for, escaped', () => {
    const out = open('/<img src=x onerror=alert(1)>', BROWSER);
    expect(out.html).toContain('&lt;img');
    expect(out.html).not.toContain('<img src=x');
  });

  it('keeps problem+json for the app, for API paths and for anything but GET/HEAD', () => {
    expect(open('/', 'application/json').body).toMatchObject({ status: 404, code: 'NOT_FOUND' });
    expect(open('/api/v1/nothing', BROWSER).body).toMatchObject({ status: 404, code: 'NOT_FOUND' });
    expect(open('/', BROWSER, 'POST').body).toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });
});
