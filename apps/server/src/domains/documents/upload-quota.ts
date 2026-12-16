import { z } from 'zod';
import { snapshotSchema } from '../runtime-config/limits.js';

const usageSchema = z.strictObject({
  acceptedBytes: z.number().int().nonnegative(),
  acceptedFiles: z.number().int().nonnegative(),
  acceptedPages: z.number().int().nonnegative(),
  reservedBytes: z.number().int().nonnegative(),
  reservedFiles: z.number().int().nonnegative(),
});
const positiveInteger = z.number().int().positive();

export type UploadUsage = Readonly<z.infer<typeof usageSchema>>;
type Violation = 'BYTES' | 'FILES' | 'PAGES' | 'RESERVATION_BYTES';
type QuotaDecision = Readonly<{ allowed: boolean; violations: readonly Violation[] }>;

// Pure arithmetic only. A caller must establish authority, locks and valid reservation state.
function checkQuota(
  snapshot: unknown,
  usage: UploadUsage,
  bytes: number,
  pages: number,
): QuotaDecision {
  const { limits } = snapshotSchema.parse(snapshot);
  const current = usageSchema.parse(usage);
  const violations: Violation[] = [];

  // BigInt avoids rounding if corrupt or historical aggregate counts approach safe integer limits.
  if (
    BigInt(current.acceptedBytes) + BigInt(current.reservedBytes) + BigInt(bytes) >
    BigInt(limits.maxPdfBytesPerRequest)
  ) {
    violations.push('BYTES');
  }
  if (
    BigInt(current.acceptedFiles) + BigInt(current.reservedFiles) + 1n >
    BigInt(limits.maxPdfFilesPerRequest)
  ) {
    violations.push('FILES');
  }
  if (BigInt(current.acceptedPages) + BigInt(pages) > BigInt(limits.maxPdfPagesPerRequest)) {
    violations.push('PAGES');
  }

  return Object.freeze({ allowed: violations.length === 0, violations: Object.freeze(violations) });
}

// Admission uses a live snapshot and counts active reservations. Page count is not known yet.
export function checkUploadReservation(
  liveSnapshot: unknown,
  usage: UploadUsage,
  requestedBytes: number,
): QuotaDecision {
  return checkQuota(liveSnapshot, usage, positiveInteger.parse(requestedBytes), 1);
}

// Acceptance replaces this attempt's reservation with actual usage, never double-counting it.
// otherUsage excludes this reservation but includes every other active reservation.
export function checkUploadAcceptance(
  pinnedSnapshot: unknown,
  otherUsage: UploadUsage,
  reservedBytes: number,
  actualBytes: number,
  actualPages: number,
): QuotaDecision {
  const reserved = positiveInteger.parse(reservedBytes);
  const bytes = positiveInteger.parse(actualBytes);
  const pages = positiveInteger.parse(actualPages);
  const decision = checkQuota(pinnedSnapshot, otherUsage, bytes, pages);
  if (bytes <= reserved) return decision;
  return Object.freeze({
    allowed: false,
    violations: Object.freeze<Violation[]>(['RESERVATION_BYTES', ...decision.violations]),
  });
}
