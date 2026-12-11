import type { Transaction } from 'kysely';
import {
  readActive,
  readHistory,
  storeRevision,
  type RuntimeConfigDb,
} from '../../infrastructure/database/runtime-config-repository.js';
import {
  initialLimits,
  limitsSchema,
  maximumRevision,
  ownerIdSchema,
  revisionSchema,
  sameLimits,
  type LimitChanges,
  type LimitsPolicy,
  type LimitsSnapshot,
} from './limits.js';

const advisoryMaxAgeMs = 5000;
const readBudgetMs = 2000;

type UpdateResult =
  | { kind: 'changed' | 'unchanged'; snapshot: LimitsSnapshot }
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
  allows: LimitsPolicy = (limits) => sameLimits(limits, initialLimits),
) {
  let generation = 0;
  let advisory: { snapshot: LimitsSnapshot; expiresAt: number } | undefined;
  let refreshing: Promise<LimitsSnapshot> | undefined;
  let historyRunning = false;

  function checkPolicy(snapshot: LimitsSnapshot): LimitsSnapshot {
    if (!allows(snapshot.limits)) throw new Error('Stored configuration exceeds approved policy');
    return snapshot;
  }

  function invalidate() {
    generation++;
    advisory = undefined;
  }

  async function readAdvisory() {
    if (advisory && performance.now() < advisory.expiresAt) return advisory.snapshot;
    if (refreshing) return refreshing;
    const started = performance.now();
    const currentGeneration = generation;
    const read = readActive(database, 'advisory').then((row) => {
      const snapshot = checkPolicy(row);
      // A late refresh must never repopulate the cache after an update or unknown commit.
      const expiresAt = started + advisoryMaxAgeMs;
      if (currentGeneration !== generation || performance.now() >= started + readBudgetMs)
        throw new Error('Configuration read was superseded or too late');
      advisory = { snapshot, expiresAt };
      return snapshot;
    });
    const clear = () => {
      refreshing = undefined;
    };
    // Retain the single-flight slot until the actual query settles, even if callers timed out.
    refreshing = boundedRead(read);
    void read.then(clear, clear);
    return refreshing;
  }

  async function listHistory(beforeRevision?: string) {
    const cursor = beforeRevision === undefined ? undefined : revisionSchema.parse(beforeRevision);
    if (historyRunning) throw new Error('Configuration history is busy');
    historyRunning = true;
    const read = readHistory(database, cursor);
    const clear = () => {
      historyRunning = false;
    };
    void read.then(clear, clear);
    return boundedRead(read);
  }

  async function writeLocked(
    db: RuntimeConfigDb,
    actor: string,
    expectedRevision: string,
    changes: LimitChanges,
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
    await storeRevision(db, ownerIdSchema.parse(actor), current, next);
    return { kind: 'changed', snapshot: next };
  }

  return {
    invalidate,
    readAdvisory,
    listHistory,
    writeLocked,
    async readForAdmission(tx: Transaction<Record<string, never>>) {
      return checkPolicy(await readActive(tx, 'admission'));
    },
  };
}
