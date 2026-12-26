import { z } from 'zod';
import {
  accountDeletionIntentSchema,
  recoveryRecordSchema,
  type AccountDeletionIntent,
  type IndependentRecoveryLedger,
} from '../../infrastructure/recovery/recovery-ledger.js';

type DeletionOutcome = 'unconfirmed' | 'pending' | 'complete';

function sameIntent(left: AccountDeletionIntent, right: AccountDeletionIntent): boolean {
  return (
    left.intentId === right.intentId &&
    left.accountId === right.accountId &&
    left.preparedAt === right.preparedAt
  );
}

async function confirmIntent(ledger: IndependentRecoveryLedger, intent: AccountDeletionIntent) {
  try {
    await ledger.appendOnce(intent);
  } catch {
    // The append may have committed before the response was lost. Confirm the same key.
  }
  try {
    const actual = accountDeletionIntentSchema.parse(
      await ledger.readDurableAccountIntent(intent.intentId),
    );
    return sameIntent(actual, intent);
  } catch {
    return false;
  }
}

export function createDeletionRecovery(
  ledger: IndependentRecoveryLedger,
  store: {
    // Reacquire identity authority locks and validate or restore the matching fence.
    // Completion means that all required cleanup is confirmed, including any retryable work.
    cleanConfirmedIntent(intent: AccountDeletionIntent): Promise<'complete' | 'pending'>;
  },
) {
  async function clean(intent: AccountDeletionIntent): Promise<'complete' | 'pending'> {
    try {
      return await store.cleanConfirmedIntent(intent);
    } catch {
      // The intent is irrevocable even if cleanup has an uncertain result.
      return 'pending';
    }
  }

  async function settleFence(record: AccountDeletionIntent): Promise<DeletionOutcome> {
    const intent = accountDeletionIntentSchema.parse(record);
    if (!(await confirmIntent(ledger, intent))) return 'unconfirmed';
    return clean(intent);
  }

  // The restore runner owns admission and can only reopen it after all recovery kinds pass.
  async function replayAccountDeletions(survivingFences: readonly AccountDeletionIntent[]) {
    const records = z.array(recoveryRecordSchema).parse(await ledger.readVerifiedRestoreSnapshot());
    const intents = new Map<string, AccountDeletionIntent>();
    const accounts = new Map<string, string>();
    function register(intent: AccountDeletionIntent) {
      const previous = intents.get(intent.intentId);
      const accountIntent = accounts.get(intent.accountId);
      if (
        (previous && !sameIntent(previous, intent)) ||
        (accountIntent && accountIntent !== intent.intentId)
      )
        throw new Error('Conflicting deletion recovery evidence');
      intents.set(intent.intentId, intent);
      accounts.set(intent.accountId, intent.intentId);
    }

    for (const record of records) if (record.kind === 'account-deletion') register(record);
    const confirmed = new Set(intents.keys());
    for (const fence of survivingFences) register(accountDeletionIntentSchema.parse(fence));

    for (const intent of intents.values()) {
      if (!confirmed.has(intent.intentId) && !(await confirmIntent(ledger, intent)))
        throw new Error('Deletion recovery intent unconfirmed');
    }
    for (const intent of intents.values()) {
      if ((await clean(intent)) !== 'complete')
        throw new Error('Deletion recovery cleanup pending');
    }
  }

  return { settleFence, replayAccountDeletions };
}
