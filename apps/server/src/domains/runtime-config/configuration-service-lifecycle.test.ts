import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  readHistory,
  type RuntimeConfigDb,
} from '../../infrastructure/database/runtime-config-repository.js';
import { createConfigurationService } from './configuration-service.js';

vi.mock('../../infrastructure/database/runtime-config-repository.js', () => ({
  readActive: vi.fn(),
  readHistory: vi.fn(),
  storeRevision: vi.fn(),
}));

describe('configuration history drain', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it('tracks the actual history read after its response deadline', async () => {
    vi.useFakeTimers();
    let complete!: (value: Awaited<ReturnType<typeof readHistory>>) => void;
    const query = new Promise<Awaited<ReturnType<typeof readHistory>>>((resolve) => {
      complete = resolve;
    });
    vi.mocked(readHistory).mockReturnValueOnce(query);
    const service = createConfigurationService({} as RuntimeConfigDb);
    const timedOut = expect(service.listHistory()).rejects.toThrow('Configuration read timed out');
    await vi.advanceTimersByTimeAsync(2000);
    await timedOut;

    // A second request cannot consume another history slot while the first query is still active.
    await expect(service.listHistory()).rejects.toThrow('Configuration history is busy');
    let idle = false;
    const drained = service.waitForHistoryIdle().then(() => {
      idle = true;
    });
    await Promise.resolve();
    expect(idle).toBe(false);

    complete({ data: [], meta: { oldestRetainedRevision: '1', nextBeforeRevision: null } });
    await drained;
    expect(idle).toBe(true);
  });
});
