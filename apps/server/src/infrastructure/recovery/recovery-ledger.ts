import { z } from 'zod';

export const accountDeletionIntentSchema = z.strictObject({
  kind: z.literal('account-deletion'),
  accountId: z.string().min(1).max(36),
  intentId: z.uuidv4(),
  preparedAt: z.iso.datetime({ precision: 3 }),
});

export const recoveryRecordSchema = z.discriminatedUnion('kind', [
  accountDeletionIntentSchema,
  z.strictObject({
    kind: z.literal('document-purge'),
    documentId: z.uuidv4(),
    generation: z.string().regex(/^[1-9][0-9]{0,19}$/),
    preparedAt: z.iso.datetime({ precision: 3 }),
  }),
]);

export type AccountDeletionIntent = z.infer<typeof accountDeletionIntentSchema>;
export type RecoveryRecord = z.infer<typeof recoveryRecordSchema>;

export interface IndependentRecoveryLedger {
  // Insertion is conditional and keyed by record kind and immutable identity.
  appendOnce(record: RecoveryRecord): Promise<void>;
  readDurableAccountIntent(intentId: string): Promise<unknown>;
  // Reject if completeness, integrity or the required backup horizon cannot be verified.
  readVerifiedRestoreSnapshot(): Promise<unknown>;
}
