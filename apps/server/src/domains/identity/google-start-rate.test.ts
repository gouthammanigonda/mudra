import { describe, expect, it, vi } from 'vitest';
import { createGoogleHttpBoundary } from './google-http-boundary.js';

const origin = 'https://mudra.example.invalid';

function fixture(status: number, retry: string | null, allowed = true) {
  const handler = vi.fn(async () => {
    const headers = new Headers({
      'set-cookie': 'synthetic=secret',
      location: 'https://example.invalid/synthetic-secret',
    });
    if (retry !== null) headers.set('retry-after', retry);
    return Response.json({ authorizationUrl: 'synthetic-secret' }, { status, headers });
  });
  const consume = vi.fn(async () => ({ allowed, retryAfterSeconds: 42 }));
  const unused = async () => {
    throw new Error('Unexpected fixture operation');
  };
  const boundary = createGoogleHttpBoundary({
    origin,
    clientId: 'synthetic-client.apps.googleusercontent.com',
    auth: { handler },
    csrf: { inspect: unused },
    limiter: { consume },
    callback: unused,
    signupVerification: unused,
    link: { start: unused, finish: unused },
  });
  const run = () =>
    boundary(
      new Request(origin + '/api/auth/google/start', {
        method: 'POST',
        headers: {
          origin,
          'content-type': 'application/json',
          'x-mudra-csrf': 'bootstrap',
        },
        body: '{}',
      }),
      '127.0.0.1',
    );
  return { handler, consume, run };
}

async function check(response: Response, status: number, code: string, retry: string | null) {
  expect(response.status).toBe(status);
  expect(response.headers.get('retry-after')).toBe(retry);
  expect(response.headers.getSetCookie()).toEqual([]);
  expect(response.headers.get('location')).toBeNull();
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  expect(response.headers.get('referrer-policy')).toBe('no-referrer');
  expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  const requestId = response.headers.get('x-request-id');
  expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
  expect(await response.json()).toEqual({
    error: { code, message: 'Authentication request could not be completed', requestId },
  });
}

describe('F02-GOOGLE-RATE-01 Google initiation', () => {
  it.each([
    ['1', '1'],
    ['27', '27'],
    ['86400', '86400'],
    [null, '60'],
    ['', '60'],
    ['0', '60'],
    ['-1', '60'],
    ['86401', '60'],
    ['1.5', '60'],
    ['1e2', '60'],
    ['0x10', '60'],
    ['1, 2', '60'],
    ['Wed, 21 Oct 2015 07:28:00 GMT', '60'],
  ])('sanitizes upstream Retry-After %s to %s', async (retry, expected) => {
    const { handler, consume, run } = fixture(429, retry);
    await check(await run(), 429, 'RATE_LIMIT', expected);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(consume).toHaveBeenCalledWith(
      { name: 'google-start-ip-v1', limit: 30, windowSeconds: 900 },
      ['127.0.0.1'],
    );
  });

  it('preserves the durable quota and does not call the upstream handler', async () => {
    const { handler, run } = fixture(429, '10', false);
    await check(await run(), 429, 'RATE_LIMIT', '42');
    expect(handler).not.toHaveBeenCalled();
  });

  it('preserves genuine upstream service failure without forwarding headers', async () => {
    const { run } = fixture(503, '10');
    await check(await run(), 503, 'TEMPORARY_UNAVAILABLE', null);
  });
});
