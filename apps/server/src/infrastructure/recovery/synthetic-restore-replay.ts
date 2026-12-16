import { z } from 'zod';
import {
  accountDeletionIntentSchema,
  type AccountDeletionIntent,
  type RecoveryRecord,
} from './recovery-ledger.js';
import { verifySyntheticRestoreInventory } from './synthetic-restore-inventory.js';

type DocumentPurge = Extract<RecoveryRecord, { kind: 'document-purge' }>;

interface FixturePorts {
  readWriterBoundary(): Promise<string>;
  replayAccounts(
    records: readonly RecoveryRecord[],
    survivingFences: readonly AccountDeletionIntent[],
  ): Promise<void>;
  replayDocumentPurge(record: DocumentPurge): Promise<'complete' | 'pending'>;
  verifyReadiness(): Promise<'verified' | 'pending'>;
}

// Synthetic only: ports and writer boundary are fixtures, not authenticated
// operating controls. No admission, production configuration or live IO.
export async function rehearseSyntheticRestore(
  input: {
    backup: unknown;
    cutover: unknown;
    coverage: unknown;
    pages: unknown;
    survivingFences: unknown;
  },
  ports: FixturePorts,
): Promise<'synthetic-replay-complete'> {
  try {
    const records = verifySyntheticRestoreInventory(
      input.backup,
      input.cutover,
      input.coverage,
      input.pages,
    );
    const cutover = z.iso.datetime({ precision: 3 }).parse(input.cutover);
    const fences = z.array(accountDeletionIntentSchema).max(1000).parse(input.survivingFences);
    if (fences.some((fence) => fence.preparedAt > cutover)) {
      throw new Error('Invalid fixture fence');
    }
    const { boundary } = z
      .object({ boundary: z.string().min(1).max(128) })
      .parse(input.coverage);

    async function checkBoundary() {
      if ((await ports.readWriterBoundary()) !== boundary) {
        throw new Error('Fixture writer boundary changed');
      }
    }

    await checkBoundary();
    // The existing identity replay validates conflicting surviving fences and
    // confirms unresolved intents before its cleanup. No identity-only success
    // is treated as a complete restore.
    await ports.replayAccounts(records, fences);
    await checkBoundary();
    for (const record of records) {
      if (record.kind !== 'document-purge') continue;
      if ((await ports.replayDocumentPurge(record)) !== 'complete') {
        throw new Error('Fixture purge pending');
      }
      await checkBoundary();
    }
    if ((await ports.verifyReadiness()) !== 'verified') {
      throw new Error('Fixture readiness pending');
    }
    await checkBoundary();
    return 'synthetic-replay-complete';
  } catch {
    // Failure or interruption leaves admission outside this rehearsal closed.
    // All real cleanup ports must eventually prove idempotent replay.
    throw new Error('Synthetic restore replay blocked');
  }
}
