import { performance } from 'node:perf_hooks';
import { parseSnapshot, type Snapshot } from './limits.js';

const maxAgeMs = 5_000;

type CacheEntry = { snapshot: Snapshot; startedAt: number };
type Refresh = { generation: number; promise: Promise<CacheEntry> };

// Advisory reads only. Never expose this cache as a quota-admission authority.
export function createAdvisoryCache(
  readActive: () => Promise<unknown>,
  now: () => number = () => performance.now(),
  decodeSnapshot: (value: unknown) => Snapshot = parseSnapshot,
) {
  let entry: CacheEntry | undefined;
  let refresh: Refresh | undefined;
  let generation = 0;

  function invalidate() {
    generation += 1;
    entry = undefined;
    refresh = undefined;
  }

  function fresh(candidate: CacheEntry) {
    const age = now() - candidate.startedAt;
    return age >= 0 && age < maxAgeMs;
  }

  function beginRefresh(): Refresh {
    const observedGeneration = generation;
    const startedAt = now();
    const promise = Promise.resolve()
      .then(readActive)
      .then((value) => {
        const candidate = { snapshot: decodeSnapshot(value), startedAt };
        if (!fresh(candidate)) throw new Error('Configuration snapshot expired');
        if (observedGeneration === generation) entry = candidate;
        return candidate;
      });
    const pending = { generation: observedGeneration, promise };
    refresh = pending;
    return pending;
  }

  async function read(): Promise<Snapshot> {
    // One bounded retry when a concurrent commit invalidates the read.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (entry && fresh(entry)) return entry.snapshot;
      const pending = refresh ?? beginRefresh();
      try {
        const candidate = await pending.promise;
        if (pending.generation !== generation) continue;
        if (!fresh(candidate)) throw new Error('Configuration snapshot expired');
        return candidate.snapshot;
      } catch (error) {
        if (pending.generation !== generation) continue;
        throw error;
      } finally {
        if (refresh === pending) refresh = undefined;
      }
    }
    throw new Error('Configuration changed during refresh');
  }

  // Both successful writes and uncertain commits invalidate the local view.
  // The next advisory read observes committed state rather than guessing.
  return { read, invalidate };
}
