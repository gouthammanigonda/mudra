import type { Transaction } from 'kysely';
import { createAdvisoryCache } from './advisory-cache.js';
import {
  readActive,
  readHistory,
  storeRevision,
  type RuntimeConfigDb,
} from '../../infrastructure/database/runtime-config-repository.js';
import {
  seedLimits,
  parseSnapshot,
  limitsSchema,
  maximumRevision,
  operatorIdSchema,
  revisionSchema,
  sameLimits,
  type Changes,
  type LimitsPolicy,
  type Limits,
  type Snapshot,
} from './limits.js';

const readBudgetMs = 2000;

type UpdateResult =
  | { kind: 'changed' | 'unchanged'; snapshot: Snapshot }
  | { kind: 'conflict'; currentRevision: string }
  | { kind: 'invalid' };

function boundedRead<T>(operation: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error('Configuration read timed out')),
      readBudgetMs,
    );
    operation.then(
      (value) => {
        clearTimeout(timeout);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timeout);
        reject(error);
      },
    );
  });
}

export function createConfigurationService(
  database: RuntimeConfigDb,
  allows: LimitsPolicy = (limits) => sameLimits(limits, seedLimits),
) {
  const advisoryReads = new Set<Promise<Snapshot>>();
  let historyRead: Promise<unknown> | undefined;

  function enforcePolicy(limits: Limits) {
    if (!allows(limits)) throw new Error('Stored configuration exceeds approved policy');
  }

  function checkPolicy(snapshot: Snapshot): Snapshot {
    enforcePolicy(snapshot.limits);
    return snapshot;
  }

  const advisory = createAdvisoryCache(
    () => {
      // Invalidation may overlap one previous refresh. Cap outstanding DB work even on timeout.
      if (advisoryReads.size >= 2) throw new Error('Configuration read is busy');
      const read = readActive(database, 'advisory');
      advisoryReads.add(read);
      const release = () => {
        advisoryReads.delete(read);
      };
      void read.then(release, release);
      return boundedRead(read);
    },
    undefined,
    (value) => parseSnapshot(value, enforcePolicy),
  );

  async function listHistory(beforeRevision?: string) {
    const cursor = beforeRevision === undefined ? undefined : revisionSchema.parse(beforeRevision);
    if (historyRead) throw new Error('Configuration history is busy');
    const read = readHistory(database, cursor);
    historyRead = read;
    const clear = () => {
      historyRead = undefined;
    };
    void read.then(clear, clear);
    return boundedRead(read);
  }

  async function writeLocked(
    db: RuntimeConfigDb,
    actor: string,
    expectedRevision: string,
    changes: Changes,
  ): Promise<UpdateResult> {
    const current = checkPolicy(await readActive(db, 'update'));
    if (current.revision !== revisionSchema.parse(expectedRevision))
      return { kind: 'conflict', currentRevision: current.revision };
    const merged = limitsSchema.safeParse({ ...current.limits, ...changes });
    if (!merged.success || !allows(merged.data)) return { kind: 'invalid' };
    if (sameLimits(current.limits, merged.data)) return { kind: 'unchanged', snapshot: current };
    if (current.revision === maximumRevision) throw new Error('Configuration revision exhausted');

    const next = Object.freeze({
      revision: (BigInt(current.revision) + 1n).toString(),
      limits: Object.freeze(merged.data),
    });
    await storeRevision(db, operatorIdSchema.parse(actor), current, next);
    return { kind: 'changed', snapshot: next };
  }

  return {
    invalidate: advisory.invalidate,
    readAdvisory: advisory.read,
    // A response deadline does not cancel an already queued or running MySQL query.
    // The lifecycle caller stops new reads before waiting for these actual operations.
    async waitForAdvisoryIdle() {
      await Promise.allSettled([...advisoryReads]);
    },
    async waitForHistoryIdle() {
      if (historyRead) await Promise.allSettled([historyRead]);
    },
    listHistory,
    writeLocked,
    async readForAdmission(tx: Transaction<Record<string, never>>) {
      return checkPolicy(await readActive(tx, 'admission'));
    },
  };
}
