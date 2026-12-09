import { afterEach, expect, test, vi } from 'vitest';
import { ApiError } from './ApiError';
import { readData, requestJson } from './requestJson';

afterEach(() => vi.unstubAllGlobals());

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('uses a relative API path, cookies, cancellation and explicit bootstrap proof', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ data: null }));
  vi.stubGlobal('fetch', fetchMock);
  const signal = new AbortController().signal;
  await expect(
    requestJson('/api/auth/get-session', { csrf: { kind: 'bootstrap' }, signal }, readData),
  ).resolves.toBeNull();
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/auth/get-session',
    expect.objectContaining({
      method: 'GET',
      credentials: 'same-origin',
      mode: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal,
    }),
  );
  const headers = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
  expect(headers.get('X-Mudra-CSRF')).toBe('bootstrap');
  expect(headers.has('Content-Type')).toBe(false);
});

test('sends a JSON write once with explicit session proof', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: 'FORBIDDEN',
            message: 'private detail',
            requestId: '12345678-1234-1234-1234-123456789abc',
          },
        },
        403,
      ),
    );
  vi.stubGlobal('fetch', fetchMock);
  await expect(
    requestJson(
      '/api/v1/me',
      {
        method: 'PATCH',
        csrf: { kind: 'session', token: 'x'.repeat(43) },
        json: { name: 'Synthetic' },
      },
      readData,
    ),
  ).rejects.toMatchObject({
    code: 'FORBIDDEN',
    status: 403,
    requestId: '12345678-1234-1234-1234-123456789abc',
    message: 'The request could not be completed.',
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const init = fetchMock.mock.calls[0]?.[1];
  expect(init?.body).toBe('{"name":"Synthetic"}');
  expect((init?.headers as Headers).get('Content-Type')).toBe('application/json');
  expect((init?.headers as Headers).get('X-Mudra-CSRF')).toBe('x'.repeat(43));
});

test.each([
  'https://example.invalid/api/auth/get-session',
  '//example.invalid/api/auth/get-session',
  '/api/auth/../v1/me',
  '/api/auth/%2e%2e/v1/me',
  '/api/auth/get-session?token=secret',
  '/api/raw',
])('rejects unsafe API paths before network access', async (path) => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  await expect(requestJson(path, {}, readData)).rejects.toMatchObject({ code: 'INVALID_API_PATH' });
  expect(fetchMock).not.toHaveBeenCalled();
});

test('rejects invalid session proof before network access', async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  await expect(
    requestJson(
      '/api/v1/me',
      { method: 'PATCH', csrf: { kind: 'session', token: 'bad' } },
      readData,
    ),
  ).rejects.toMatchObject({ code: 'INVALID_CSRF_PROOF' });
  expect(fetchMock).not.toHaveBeenCalled();
});

test('rejects non-JSON success and malformed envelopes without leaking payloads', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('<html>unexpected</html>'))
    .mockResolvedValueOnce(jsonResponse({ unexpected: true }));
  vi.stubGlobal('fetch', fetchMock);
  await expect(requestJson('/api/auth/get-session', {}, readData)).rejects.toMatchObject({
    code: 'INVALID_API_RESPONSE',
  });
  await expect(requestJson('/api/auth/get-session', {}, readData)).rejects.toBeInstanceOf(ApiError);
});

test('normalizes a network failure and does not retry', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('private URL'));
  vi.stubGlobal('fetch', fetchMock);
  await expect(requestJson('/api/auth/get-session', {}, readData)).rejects.toMatchObject({
    code: 'NETWORK_ERROR',
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('preserves cancellation instead of reporting an API failure', async () => {
  const controller = new AbortController();
  controller.abort();
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(controller.signal.reason));
  await expect(
    requestJson('/api/auth/get-session', { signal: controller.signal }, readData),
  ).rejects.toBe(controller.signal.reason);
});
