import { z } from 'zod';
import defaultsDocument from './runtime-policy-v2.defaults.json' with { type: 'json' };
import { limitsSchema, revisionSchema, seedLimits, type Limits } from './limits.js';

const ceiling = defaultsDocument.hardCeilings;
const positiveInteger = (maximum: number) => z.number().int().positive().max(maximum);
const retentionShape = {
  inactiveDraftRetentionDays: positiveInteger(ceiling.inactiveDraftRetentionDays),
  completedRetentionDays: positiveInteger(ceiling.completedRetentionDays),
  cancelledRetentionDays: positiveInteger(ceiling.cancelledRetentionDays),
  expiredRetentionDays: positiveInteger(ceiling.expiredRetentionDays),
  failedRetentionDays: positiveInteger(ceiling.failedRetentionDays),
};

// Preserve the strict v1 quota schema for reservations and public advisory reads.
const policyShape = z.strictObject({
  ...limitsSchema.shape,
  ...retentionShape,
});
export const policyV2Schema = policyShape.refine(
  (policy) => policy.maxPdfFilesPerRequest <= policy.maxPdfPagesPerRequest,
);
export const policyV2ChangesSchema = z
  .partialRecord(policyShape.keyof(), z.number().int())
  .refine((changes) => Object.keys(changes).length > 0);

const bootstrap = z
  .strictObject({
    schemaVersion: z.literal(2),
    defaults: policyV2Schema,
    hardCeilings: policyV2Schema,
  })
  .parse(defaultsDocument);

export const policyV2Version = bootstrap.schemaVersion;
export type PolicyV2 = Readonly<z.infer<typeof policyV2Schema>>;
export const seedPolicyV2: PolicyV2 = Object.freeze(bootstrap.defaults);

export function projectQuotaLimits(policy: PolicyV2): Limits {
  return Object.freeze(
    limitsSchema.parse({
      maxPdfBytesPerRequest: policy.maxPdfBytesPerRequest,
      maxPdfFilesPerRequest: policy.maxPdfFilesPerRequest,
      maxPdfPagesPerRequest: policy.maxPdfPagesPerRequest,
      maxRecipientsPerRequest: policy.maxRecipientsPerRequest,
      maxUploadedMarkBytes: policy.maxUploadedMarkBytes,
    }),
  );
}

export function samePolicyV2(left: PolicyV2, right: PolicyV2): boolean {
  return (Object.keys(seedPolicyV2) as (keyof PolicyV2)[]).every((key) => left[key] === right[key]);
}

export function assertEffectivePolicyV2(policy: PolicyV2): void {
  if (!samePolicyV2(policy, seedPolicyV2)) throw new Error('Product policy not approved');
}

export function upgradeQuotaPolicyV1(value: unknown): PolicyV2 {
  const quotas = limitsSchema.parse(value);
  return Object.freeze(policyV2Schema.parse({ ...seedPolicyV2, ...quotas }));
}

export const retentionStatusSchema = z.enum([
  'DRAFT',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
  'FINALIZATION_FAILED',
]);
type RetentionStatus = z.infer<typeof retentionStatusSchema>;
const durationKeys = {
  DRAFT: 'inactiveDraftRetentionDays',
  COMPLETED: 'completedRetentionDays',
  CANCELLED: 'cancelledRetentionDays',
  EXPIRED: 'expiredRetentionDays',
  FINALIZATION_FAILED: 'failedRetentionDays',
} as const;

export type RetentionPin = Readonly<{
  configRevision: string;
  days: number;
  purgeAt: string;
}>;

const instantSchema = z.iso.datetime({ precision: 3 });
const dayMilliseconds = 86_400_000;

function utcMilliseconds(instant: string): number {
  const validated = instantSchema.parse(instant);
  const milliseconds = Date.parse(validated);
  // Reject noncanonical or unsupported timestamps instead of normalizing them.
  if (!Number.isFinite(milliseconds) || new Date(milliseconds).toISOString() !== validated)
    throw new Error('Invalid retention instant');
  return milliseconds;
}

function deadline(anchor: string, days: number): string {
  const value = new Date(utcMilliseconds(anchor) + days * dayMilliseconds).toISOString();
  if (!/^[0-9]{4}-/.test(value) || value.slice(0, 4) === '0000')
    throw new Error('Retention deadline outside supported range');
  return value;
}

export function pinRetention(
  status: RetentionStatus,
  policy: PolicyV2,
  revision: string,
  anchor: string,
): RetentionPin {
  const key = durationKeys[retentionStatusSchema.parse(status)];
  const days = policyV2Schema.parse(policy)[key];
  return Object.freeze({
    configRevision: revisionSchema.parse(revision),
    days,
    purgeAt: deadline(anchor, days),
  });
}

export function isRetentionDue(pin: RetentionPin, now: string): boolean {
  revisionSchema.parse(pin.configRevision);
  positiveInteger(
    Math.max(
      ceiling.completedRetentionDays,
      ceiling.cancelledRetentionDays,
      ceiling.expiredRetentionDays,
      ceiling.failedRetentionDays,
      ceiling.inactiveDraftRetentionDays,
    ),
  ).parse(pin.days);
  return utcMilliseconds(now) >= utcMilliseconds(pin.purgeAt);
}

// Call only inside a guarded, meaningful DRAFT write; no policy re-read or pin replacement.
export function advanceDraftRetention(pin: RetentionPin, now: string): RetentionPin {
  retentionShape.inactiveDraftRetentionDays.parse(pin.days);
  if (isRetentionDue(pin, now)) throw new Error('Draft retention elapsed');
  return Object.freeze({ ...pin, purgeAt: deadline(now, pin.days) });
}

// Fail immediately if a future v2 defaults edit accidentally changes the approved v1 quotas.
if (
  !Object.entries(seedLimits).every(([key, value]) => seedPolicyV2[key as keyof Limits] === value)
)
  throw new Error('Runtime quota defaults diverged');
