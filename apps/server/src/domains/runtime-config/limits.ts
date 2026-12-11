import { z } from 'zod';
import bootstrap from './runtime-limits.v1.json' with { type: 'json' };

const positiveInteger = z.number().int().positive().max(2_147_483_647);
const integer = z.number().int();
const quotaValues = z.strictObject({
  maxPdfBytesPerRequest: integer,
  maxPdfFilesPerRequest: integer,
  maxPdfPagesPerRequest: integer,
  maxRecipientsPerRequest: integer,
  maxUploadedMarkBytes: integer,
});
const seed = z
  .strictObject({
    schemaVersion: z.literal(1),
    defaults: quotaValues,
    hardCeilings: quotaValues,
  })
  .parse(bootstrap);

const { hardCeilings } = seed;
for (const ceiling of Object.values(hardCeilings)) positiveInteger.parse(ceiling);
const boundedValues = z.strictObject({
  maxPdfBytesPerRequest: positiveInteger.max(hardCeilings.maxPdfBytesPerRequest),
  maxPdfFilesPerRequest: positiveInteger.max(hardCeilings.maxPdfFilesPerRequest),
  maxPdfPagesPerRequest: positiveInteger.max(hardCeilings.maxPdfPagesPerRequest),
  maxRecipientsPerRequest: positiveInteger.max(hardCeilings.maxRecipientsPerRequest),
  maxUploadedMarkBytes: positiveInteger.max(hardCeilings.maxUploadedMarkBytes),
});

export const limitsSchema = boundedValues.refine(
  (limits) => limits.maxPdfFilesPerRequest <= limits.maxPdfPagesPerRequest,
);
export const changesSchema = quotaValues
  .partial()
  .refine((changes) => Object.keys(changes).length > 0);
export const ownerIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,36}$/);
export const maximumRevision = '18446744073709551615';
export const revisionSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,19}$/)
  .refine((revision) => revision.length < maximumRevision.length || revision <= maximumRevision);
export const limitsSchemaVersion = seed.schemaVersion;
// v1 is immutable. A later schema version must add its own bootstrap file and migration.
export const initialLimits = Object.freeze(limitsSchema.parse(seed.defaults));

export type Limits = Readonly<z.infer<typeof limitsSchema>>;
export type LimitChanges = z.infer<typeof changesSchema>;
export type LimitsSnapshot = Readonly<{ revision: string; limits: Limits }>;
export type LimitsPolicy = (limits: Limits) => boolean;

export function sameLimits(left: Limits, right: Limits): boolean {
  return (
    left.maxPdfBytesPerRequest === right.maxPdfBytesPerRequest &&
    left.maxPdfFilesPerRequest === right.maxPdfFilesPerRequest &&
    left.maxPdfPagesPerRequest === right.maxPdfPagesPerRequest &&
    left.maxRecipientsPerRequest === right.maxRecipientsPerRequest &&
    left.maxUploadedMarkBytes === right.maxUploadedMarkBytes
  );
}
