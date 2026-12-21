import { z } from 'zod';
import { objectIdentity, type ObjectIdentity } from '../../domains/documents/private-object.js';
import {
  accountDeletionIntentSchema,
  type IndependentRecoveryLedger,
} from '../recovery/recovery-ledger.js';

// Internal job payload. Never take a storage key or an account completion instruction.
const requestSchema = z.strictObject({
  attemptId: z.uuidv4(),
  objectId: z.uuidv4(),
  intent: accountDeletionIntentSchema,
});
export type CleanupAttempt = Readonly<z.infer<typeof requestSchema>>;
const lockedSchema = z.strictObject({
  binding: requestSchema,
  key: z.string(),
  kind: z.literal('ORIGINAL'),
  state: z.enum(['STAGED', 'VERIFIED', 'DELETING']),
  due: z.literal(true),
  files: z.literal(0),
  reservations: z.literal(0),
  attempts: z.literal(0),
  marks: z.literal(0),
  finals: z.literal(0),
  inventoryComplete: z.literal(true),
  writesClosed: z.literal(true),
});

// The store must acquire the matching account fence, durable attempt and object
// locks, reject stale ownership, and commit before resolving. DELETING prevents
// new references and key reuse across retries. Never perform network I/O here.
export interface SettlementStore {
  locked<T>(
    attempt: CleanupAttempt,
    work: (
      snapshot: unknown,
      actions: {
        markDeleting(): Promise<boolean>;
        recordAbsence(): Promise<boolean>;
      },
    ) => Promise<T>,
  ): Promise<T>;
}

// Separate from PrivateObjectStorage. No live implementation or API wiring.
export interface CleanupProvider {
  // Settled means no in-flight or future writes and known version semantics.
  writes(
    object: ObjectIdentity,
    attemptId: string,
    signal: AbortSignal,
  ): Promise<'settled' | 'unknown'>;
  remove(
    object: ObjectIdentity,
    attemptId: string,
    signal: AbortSignal,
  ): Promise<'acknowledged' | 'unknown'>;
  verify(
    object: ObjectIdentity,
    attemptId: string,
    signal: AbortSignal,
  ): Promise<'absent-all-versions' | 'present' | 'unknown'>;
}

export function createSettlementWorker(
  ledger: Pick<IndependentRecoveryLedger, 'readDurableAccountIntent'>,
  store: SettlementStore,
  provider: CleanupProvider,
) {
  return async function settle(
    payload: unknown,
    signal: AbortSignal,
  ): Promise<'pending' | 'absence-recorded'> {
    try {
      const attempt = requestSchema.parse(payload);
      Object.freeze(attempt.intent);
      Object.freeze(attempt);
      const { intent, attemptId, objectId } = attempt;
      const object = objectIdentity('ORIGINAL', objectId);
      const matches = (record: typeof intent) =>
        record.accountId === intent.accountId &&
        record.intentId === intent.intentId &&
        record.preparedAt === intent.preparedAt;
      const check = async (phase: 'prepare' | 'remove' | 'record') => {
        signal.throwIfAborted();
        const confirmed = accountDeletionIntentSchema.parse(
          await ledger.readDurableAccountIntent(intent.intentId),
        );
        if (!matches(confirmed)) return false;
        signal.throwIfAborted();
        return store.locked(attempt, async (raw, actions) => {
          const snapshot = lockedSchema.parse(raw);
          const { binding } = snapshot;
          if (
            !matches(binding.intent) ||
            binding.attemptId !== attemptId ||
            binding.objectId !== objectId ||
            snapshot.key !== object.key
          )
            return false;
          signal.throwIfAborted();
          if (snapshot.state !== 'DELETING')
            return phase === 'prepare' && (await actions.markDeleting()) === true;
          return phase !== 'record' || (await actions.recordAbsence()) === true;
        });
      };
      if ((await check('prepare')) !== true) return 'pending';
      signal.throwIfAborted();
      if (
        (await provider.writes(object, attemptId, signal)) !== 'settled' ||
        (await check('remove')) !== true
      )
        return 'pending';
      signal.throwIfAborted();
      if ((await provider.remove(object, attemptId, signal)) !== 'acknowledged') return 'pending';
      signal.throwIfAborted();
      if ((await provider.writes(object, attemptId, signal)) !== 'settled') return 'pending';
      signal.throwIfAborted();
      if ((await provider.verify(object, attemptId, signal)) !== 'absent-all-versions')
        return 'pending';
      return (await check('record')) === true ? 'absence-recorded' : 'pending';
    } catch {
      // Unknown commit, provider timeout or incomplete proof must be reconciled
      // from the original durable attempt. Never infer deletion from an error.
      return 'pending';
    }
  };
}
