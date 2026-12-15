import type { Transaction } from 'kysely';
import { createAdvisoryCache } from './advisory-cache.js';
import {
  readActive,
  readHistory,
  storeRevision,
  readActiveV2,
  readHistoryV2,
  storeRevisionV2,
  type RuntimeConfigDb,
} from '../../infrastructure/database/runtime-config-repository.js';
import {
  seedLimits,
  changesInputSchema,
  limitsSchema,
  maximumRevision,
  operatorIdSchema,
  revisionSchema,
  sameLimits,
  type LimitsPolicy,
  type Limits,
} from './limits.js';

import {
  policyV2Schema,
  policyV2ChangesSchema,
  projectQuotaLimits,
  samePolicyV2,
  seedPolicyV2,
  type PolicyV2,
} from './retention-policy.js';

const readBudgetMs = 2000;

type PolicySnapshot<P> = Readonly<{ revision: string; limits: P }>;
type Mode = 'advisory' | 'admission' | 'update';
type ParseResult<P> = { success: true; data: P } | { success: false };
type Adapter<P extends Limits, H> = {
  read: (db: RuntimeConfigDb, mode: Mode) => Promise<PolicySnapshot<P>>;
  history: (db: RuntimeConfigDb, cursor?: string) => Promise<H>;
  store: (
    db: RuntimeConfigDb,
    actor: string,
    previous: PolicySnapshot<P>,
    next: PolicySnapshot<P>,
  ) => Promise<void>;
  parse: (value: unknown) => ParseResult<P>;
  parseChanges: (value: unknown) => ParseResult<Partial<P>>;
  same: (left: P, right: P) => boolean;
  allows: (policy: P) => boolean;
  project: (policy: P) => Limits;
};

type UpdateResult<P> =
  | { kind: 'changed' | 'unchanged'; snapshot: PolicySnapshot<P> }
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

function createPolicyService<P extends Limits, H>(
  database: RuntimeConfigDb,
  adapter: Adapter<P, H>,
) {
  const advisoryReads = new Set<Promise<PolicySnapshot<P>>>();
  let historyRead: Promise<unknown> | undefined;

  function checkPolicy(snapshot: PolicySnapshot<P>): PolicySnapshot<P> {
    const parsed = adapter.parse(snapshot.limits);
    if (!parsed.success || !adapter.allows(parsed.data))
      throw new Error('Stored configuration exceeds approved policy');
    return Object.freeze({
      revision: revisionSchema.parse(snapshot.revision),
      limits: Object.freeze(parsed.data),
    });
  }

  const advisory = createAdvisoryCache(
    () => {
      // Invalidation may overlap one previous refresh. Cap outstanding DB work even on timeout.
      if (advisoryReads.size >= 2) throw new Error('Configuration read is busy');
      const read = adapter.read(database, 'advisory');
      advisoryReads.add(read);
      const release = () => {
        advisoryReads.delete(read);
      };
      void read.then(release, release);
      return boundedRead(read).then((value) => {
        const checked = checkPolicy(value);
        return { revision: checked.revision, limits: adapter.project(checked.limits) };
      });
    },
    undefined,
    (value) => {
      // The full policy was validated before producing the public quota projection.
      const snapshot = value as PolicySnapshot<Limits>;
      return Object.freeze({
        revision: revisionSchema.parse(snapshot.revision),
        limits: Object.freeze(limitsSchema.parse(snapshot.limits)),
      });
    },
  );

  async function listHistory(beforeRevision?: string) {
    const cursor = beforeRevision === undefined ? undefined : revisionSchema.parse(beforeRevision);
    if (historyRead) throw new Error('Configuration history is busy');
    const read = adapter.history(database, cursor);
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
    changes: unknown,
  ): Promise<UpdateResult<P>> {
    const current = checkPolicy(await adapter.read(db, 'update'));
    if (current.revision !== revisionSchema.parse(expectedRevision))
      return { kind: 'conflict', currentRevision: current.revision };
    const patch = adapter.parseChanges(changes);
    if (!patch.success) return { kind: 'invalid' };
    const merged = adapter.parse({ ...current.limits, ...patch.data });
    if (!merged.success || !adapter.allows(merged.data)) return { kind: 'invalid' };
    if (adapter.same(current.limits, merged.data)) return { kind: 'unchanged', snapshot: current };
    if (current.revision === maximumRevision) throw new Error('Configuration revision exhausted');

    const next = Object.freeze({
      revision: (BigInt(current.revision) + 1n).toString(),
      limits: Object.freeze(merged.data),
    });
    await adapter.store(db, operatorIdSchema.parse(actor), current, next);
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
      return checkPolicy(await adapter.read(tx, 'admission'));
    },
  };
}

export function createConfigurationService(
  database: RuntimeConfigDb,
  allows: LimitsPolicy = (limits) => sameLimits(limits, seedLimits),
) {
  return createPolicyService<Limits, Awaited<ReturnType<typeof readHistory>>>(database, {
    read: readActive,
    history: readHistory,
    store: storeRevision,
    parse: (value) => limitsSchema.safeParse(value),
    parseChanges: (value) => changesInputSchema.safeParse(value),
    same: sameLimits,
    allows,
    project: (limits) => limits,
  });
}

export function createConfigurationServiceV2(
  database: RuntimeConfigDb,
  allows: (policy: PolicyV2) => boolean = (policy) => samePolicyV2(policy, seedPolicyV2),
) {
  return createPolicyService<PolicyV2, Awaited<ReturnType<typeof readHistoryV2>>>(database, {
    read: readActiveV2,
    history: readHistoryV2,
    store: storeRevisionV2,
    parse: (value) => policyV2Schema.safeParse(value),
    parseChanges: (value) => policyV2ChangesSchema.safeParse(value),
    same: samePolicyV2,
    allows,
    project: projectQuotaLimits,
  });
}
