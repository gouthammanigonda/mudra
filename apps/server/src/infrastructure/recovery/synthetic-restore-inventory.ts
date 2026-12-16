import { createHash } from 'node:crypto';
import { z } from 'zod';
import { recoveryRecordSchema, type RecoveryRecord } from './recovery-ledger.js';

// Synthetic contract rehearsal only. An expected inventory must come from a
// fixture independent of the pages being verified. This module does not
// authenticate operational evidence, contact storage or authorize admission.
const timestamp = z.iso.datetime({ precision: 3 });
const label = z.string().min(1).max(128);
const key = z.string().min(1).max(128);
const backupSchema = z.strictObject({ id: label, capturedAt: timestamp });
const maxRecords = 1000;
const maxPages = 100;
const coverageSchema = z.strictObject({
  backup: backupSchema,
  cutover: timestamp,
  boundary: label,
  intervals: z
    .array(z.strictObject({ from: timestamp, through: timestamp }))
    .min(1)
    .max(maxPages),
  expected: z
    .array(z.strictObject({ key, sha256: z.string().regex(/^[a-f0-9]{64}$/) }))
    .max(maxRecords),
});
const pageSchema = z.strictObject({
  boundary: label,
  cursor: label.nullable(),
  nextCursor: label.nullable(),
  objects: z
    .array(z.strictObject({ key, bytes: z.instanceof(Buffer) }))
    .max(maxRecords),
});

function recordKey(record: RecoveryRecord): string {
  return record.kind === 'account-deletion'
    ? `v1/account-deletion/${record.intentId}.json`
    : `v1/document-purge/${record.documentId}/${record.generation}.json`;
}

function reject(): never {
  throw new Error('Synthetic restore inventory unverified');
}

export function verifySyntheticRestoreInventory(
  requestedBackup: unknown,
  requestedCutover: unknown,
  fixtureCoverage: unknown,
  observedPages: unknown,
): RecoveryRecord[] {
  try {
    const backup = backupSchema.parse(requestedBackup);
    const cutover = timestamp.parse(requestedCutover);
    const evidence = coverageSchema.parse(fixtureCoverage);
    const pages = z.array(pageSchema).min(1).max(maxPages).parse(observedPages);
    if (
      backup.id !== evidence.backup.id ||
      backup.capturedAt !== evidence.backup.capturedAt ||
      cutover !== evidence.cutover ||
      backup.capturedAt > cutover
    )
      reject();

    // Conservative fixture rule: continuous protection must cover the full
    // backup-to-cutover interval. Unknown earlier backups remain quarantined.
    let covered = backup.capturedAt;
    for (const interval of evidence.intervals) {
      if (interval.from > covered || interval.through < interval.from || interval.through < covered)
        reject();
      covered = interval.through;
    }
    if (covered !== cutover) reject();

    const expected = new Map<string, string>();
    for (const entry of evidence.expected) {
      if (expected.has(entry.key)) reject();
      expected.set(entry.key, entry.sha256);
    }

    const records: RecoveryRecord[] = [];
    const seen = new Set<string>();
    const cursors = new Set<string>();
    let cursor: string | null = null;
    for (const [index, page] of pages.entries()) {
      if (page.boundary !== evidence.boundary || page.cursor !== cursor) reject();
      if ((page.nextCursor === null) !== (index === pages.length - 1)) reject();
      if (page.nextCursor !== null) {
        if (cursors.has(page.nextCursor)) reject();
        cursors.add(page.nextCursor);
      }
      cursor = page.nextCursor;

      for (const object of page.objects) {
        if (
          seen.size >= maxRecords ||
          seen.has(object.key) ||
          object.bytes.length < 1 ||
          object.bytes.length > 1024
        )
          reject();
        const digest = createHash('sha256').update(object.bytes).digest('hex');
        if (expected.get(object.key) !== digest) reject();
        const text = new TextDecoder('utf-8', { fatal: true }).decode(object.bytes);
        const record = recoveryRecordSchema.parse(JSON.parse(text));
        if (
          recordKey(record) !== object.key ||
          record.preparedAt > cutover ||
          !Buffer.from(JSON.stringify(record)).equals(object.bytes)
        )
          reject();
        seen.add(object.key);
        records.push(record);
      }
    }
    if (seen.size !== expected.size) reject();
    return records;
  } catch {
    // Never return partial records or expose provider/evidence contents.
    return reject();
  }
}
