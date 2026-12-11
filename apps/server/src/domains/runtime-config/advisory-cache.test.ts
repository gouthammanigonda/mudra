import { describe, expect, it, vi } from 'vitest';
import { createAdvisoryCache } from './advisory-cache.js';
import { seedLimits } from './limits.js';

const snapshot = (revision: string) => ({ revision, limits: seedLimits });

describe('CFG-T04 advisory cache', () => {
  it('coalesces refreshes, expires at five seconds and never extends stale data', async () => {
    let time = 0;
    const load = vi.fn(async () => snapshot('1'));
    const cache = createAdvisoryCache(load, () => time);
    const reads = await Promise.all([cache.read(), cache.read(), cache.read()]);
    expect(reads.map((result) => result.revision)).toEqual(['1', '1', '1']);
    expect(load).toHaveBeenCalledTimes(1);
    time = 4_999;
    await cache.read();
    expect(load).toHaveBeenCalledTimes(1);
    time = 5_000;
    load.mockRejectedValueOnce(new Error('Database unavailable'));
    await expect(cache.read()).rejects.toThrow('Database unavailable');
    load.mockResolvedValueOnce(snapshot('2'));
    expect((await cache.read()).revision).toBe('2');
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('does not publish an older in-flight result after invalidation', async () => {
    let resolveOld: (value: unknown) => void = () => {};
    const old = new Promise<unknown>((resolve) => {
      resolveOld = resolve;
    });
    const load = vi.fn<() => Promise<unknown>>();
    load.mockReturnValueOnce(old).mockResolvedValueOnce(snapshot('2'));
    const cache = createAdvisoryCache(load, () => 0);
    const pending = cache.read();
    await Promise.resolve();
    cache.invalidate();
    expect((await cache.read()).revision).toBe('2');
    resolveOld(snapshot('1'));
    expect((await pending).revision).toBe('2');
    expect((await cache.read()).revision).toBe('2');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('rejects a slow read older than the hard age and invalid persisted data', async () => {
    let time = 0;
    const load = vi.fn<() => Promise<unknown>>();
    load.mockImplementationOnce(async () => {
      time = 5_000;
      return snapshot('1');
    });
    const cache = createAdvisoryCache(load, () => time);
    await expect(cache.read()).rejects.toThrow('Configuration snapshot expired');
    load.mockResolvedValueOnce({ revision: '0', limits: seedLimits });
    await expect(cache.read()).rejects.toThrow();
    load.mockResolvedValueOnce(snapshot('1'));
    expect((await cache.read()).revision).toBe('1');
  });
});
