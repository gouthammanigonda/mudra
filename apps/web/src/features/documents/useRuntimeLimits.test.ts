import { QueryClient } from '@tanstack/react-query';
import { afterEach, expect, test, vi } from 'vitest';
import { runtimeLimitsOptions } from './useRuntimeLimits';

afterEach(() => vi.unstubAllGlobals());

test('disables reads for anonymous and unverified contexts, including manual fetches', async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient();
  try {
    for (const account of [null, { id: 'fixture', emailVerified: false }]) {
      const options = runtimeLimitsOptions(account);
      expect(options.enabled).toBe(false);
      await expect(client.fetchQuery(options)).rejects.toMatchObject({
        code: 'AUTHENTICATION_REQUIRED',
      });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  } finally {
    client.clear();
  }
});

test('uses separate opaque account keys and no automatic retry or polling', () => {
  const first = runtimeLimitsOptions({ id: 'fixture-a', emailVerified: true });
  const second = runtimeLimitsOptions({ id: 'fixture-b', emailVerified: true });
  expect(first.enabled).toBe(true);
  expect(first.queryKey).not.toEqual(second.queryKey);
  expect(first.retry).toBe(false);
  expect(first.refetchInterval).toBe(false);
  expect(first.staleTime).toBe(0);
});
