import { z } from 'zod';

// DB-05: reject non-canonical uppercase UUIDv4 values so ascii_bin lookups never miss obligations.
export const canonicalUuidV4Schema = z
  .uuidv4()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

export const accountDeletionIntentSchema = z.strictObject({
  kind: z.literal('account-deletion'),
  accountId: z.string().min(1).max(36),
  intentId: canonicalUuidV4Schema,
  preparedAt: z.iso.datetime({ precision: 3 }),
});

export const recoveryRecordSchema = z.discriminatedUnion('kind', [
  accountDeletionIntentSchema,
  z.strictObject({
    kind: z.literal('document-purge'),
    documentId: canonicalUuidV4Schema,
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
