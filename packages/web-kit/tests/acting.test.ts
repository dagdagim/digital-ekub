import { afterEach, describe, expect, it, vi } from 'vitest';
import { actingFor, call, setActingFor } from '../src/client/api';

const MEMBER = '3f0c2a5e-8d1b-4c7a-9e2f-1a2b3c4d5e6f';

function sent() {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response('{}', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  return async (path: string) => {
    await call('GET', path);
    return (fetchMock.mock.calls.at(-1)![1].headers as Record<string, string>)['x-on-behalf-of'];
  };
}

describe('acting for a relative', () => {
  afterEach(() => {
    setActingFor(null);
    vi.unstubAllGlobals();
  });

  it('sends nothing for the customer themselves', async () => {
    expect(await sent()('/api/v1/ekubs')).toBeUndefined();
  });

  it('names the relative on their calls, never on sign-in steps', async () => {
    setActingFor({ userId: MEMBER, name: 'Almaz' });
    const header = sent();
    expect(await header('/api/v1/ekubs')).toBe(MEMBER);
    expect(await header('/api/v1/auth/step-up')).toBeUndefined();
    expect(await header('/auth/logout')).toBeUndefined();
  });

  it('ignores an id that is not one', () => {
    setActingFor({ userId: 'x, admin', name: 'Bad' });
    expect(actingFor()).toBeNull();
  });
});
