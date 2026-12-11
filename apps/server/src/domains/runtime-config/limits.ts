import { z } from 'zod';
import defaultsDocument from './runtime-limits.defaults.json' with { type: 'json' };

const ceiling = defaultsDocument.hardCeilings;
const positiveInteger = (max: number) => z.number().int().positive().max(max);
const limitShape = {
  maxPdfBytesPerRequest: positiveInteger(ceiling.maxPdfBytesPerRequest),
  maxPdfFilesPerRequest: positiveInteger(ceiling.maxPdfFilesPerRequest),
  maxPdfPagesPerRequest: positiveInteger(ceiling.maxPdfPagesPerRequest),
  maxRecipientsPerRequest: positiveInteger(ceiling.maxRecipientsPerRequest),
  maxUploadedMarkBytes: positiveInteger(ceiling.maxUploadedMarkBytes),
};
const fullShape = z.strictObject(limitShape);
export const limitsSchema = fullShape.refine(
  (limits) => limits.maxPdfFilesPerRequest <= limits.maxPdfPagesPerRequest,
);
export const changesSchema = fullShape
  .partial()
  .refine((changes) => Object.keys(changes).length > 0);
// PATCH distinguishes malformed shape (400) from valid integers rejected by policy (422).
export const changesInputSchema = z
  .partialRecord(fullShape.keyof(), z.number().int())
  .refine((changes) => Object.keys(changes).length > 0);
export const maximumRevision = '18446744073709551615';
export const revisionSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,19}$/)
  .refine((value) => {
    // Keep the refinement safe even when the preceding regex fails.
    return /^[1-9][0-9]{0,19}$/.test(value) && BigInt(value) <= BigInt(maximumRevision);
  });
export const operatorIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,36}$/);

const bootstrap = z
  .strictObject({
    schemaVersion: z.literal(1),
    defaults: limitsSchema,
    hardCeilings: limitsSchema,
  })
  .parse(defaultsDocument);

export type Limits = Readonly<z.infer<typeof limitsSchema>>;
export type Changes = z.infer<typeof changesInputSchema>;
export type LimitsPolicy = (limits: Limits) => boolean;

export const limitsSchemaVersion = bootstrap.schemaVersion;
// Freeze the v1 migration fixture. Future bootstrap versions must use a new file.
export const seedLimits: Limits = Object.freeze(bootstrap.defaults);
export const snapshotSchema = z.strictObject({
  revision: revisionSchema,
  limits: limitsSchema,
});
export type Snapshot = Readonly<{ revision: string; limits: Limits }>;

export function parseSnapshot(value: unknown, enforce = assertEffectivePolicy): Snapshot {
  const snapshot = snapshotSchema.parse(value);
  enforce(snapshot.limits);
  return Object.freeze({
    revision: snapshot.revision,
    limits: Object.freeze(snapshot.limits),
  });
}

// The approved initial effective policy permits only the seed values.
// Changing effective product limits needs a separate product amendment.
export function sameLimits(left: Limits, right: Limits): boolean {
  return (Object.keys(seedLimits) as (keyof Limits)[]).every((key) => left[key] === right[key]);
}

export function assertEffectivePolicy(limits: Limits): void {
  if (!sameLimits(limits, seedLimits)) throw new Error('Product limits not approved');
}

export function mergeLimits(current: Limits, changes: unknown): Limits {
  const merged = limitsSchema.parse({ ...current, ...changesSchema.parse(changes) });
  assertEffectivePolicy(merged);
  return Object.freeze(merged);
}
