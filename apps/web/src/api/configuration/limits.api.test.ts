import { afterEach, expect, test, vi } from 'vitest';
import { getRuntimeLimits } from './limits.api';

const limits = {
  maxPdfBytesPerRequest: 25_000_000,
  maxPdfFilesPerRequest: 10,
  maxPdfPagesPerRequest: 50,
  maxRecipientsPerRequest: 10,
  maxUploadedMarkBytes: 2_000_000,
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => vi.unstubAllGlobals());

test('reads exact revision and server limits through the shared transport', async () => {
  const data = { revision: '18446744073709551615', limits };
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ data }));
  vi.stubGlobal('fetch', fetchMock);
  const signal = new AbortController().signal;
  const result = await getRuntimeLimits(signal);
  expect(result).toEqual(data);
  expect(Object.isFrozen(result)).toBe(true);
  expect(Object.isFrozen(result.limits)).toBe(true);
  const options = {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
  };
  expect(fetchMock).toHaveBeenCalledWith('/api/v1/config/limits', expect.objectContaining(options));
});

test.each([
  { data: { revision: '0', limits } },
  { data: { revision: '01', limits } },
  { data: { revision: 1, limits } },
  { data: { revision: '18446744073709551616', limits } },
  { data: { revision: '1', limits: { ...limits, maxPdfBytesPerRequest: 25_000_001 } } },
  { data: { revision: '1', limits: { ...limits, maxPdfFilesPerRequest: 1.5 } } },
  { data: { revision: '1', limits: { ...limits, maxPdfPagesPerRequest: 9 } } },
  { data: { revision: '1', limits: { ...limits, unknown: 1 } } },
  { data: { revision: '1', limits: { maxPdfFilesPerRequest: 10 } } },
  { data: { revision: '1', limits }, unexpected: true },
])('rejects a malformed configuration response', async (body) => {
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(body)));
  await expect(getRuntimeLimits(new AbortController().signal)).rejects.toMatchObject({
    code: 'INVALID_API_RESPONSE',
  });
});

test('returns an unavailable error without substituting default quotas', async () => {
  const response = jsonResponse({ error: { code: 'TEMPORARY_UNAVAILABLE' } }, 503);
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(response));
  await expect(getRuntimeLimits(new AbortController().signal)).rejects.toMatchObject({
    code: 'TEMPORARY_UNAVAILABLE',
    status: 503,
  });
});
