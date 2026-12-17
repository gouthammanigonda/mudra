import { sql } from 'kysely';
import type { Pool } from 'mysql2';
import { fileRemovalInput, planFileRemoval } from '../../domains/documents/file-removal.js';
import { withAccountAuthority } from '../../domains/identity/account-authority.js';
import {
  readLockedSessionClock,
  type SessionIdentity,
} from '../../domains/identity/session-activity.js';
import { maximumRevision } from '../../domains/runtime-config/limits.js';
import {
  advanceDraftRetention,
  assertEffectivePolicyV2,
} from '../../domains/runtime-config/retention-policy.js';
import { readActiveV2 } from './runtime-config-repository.js';
import { readUsage } from './upload-reservation-service.js';

type RemovalOutcome =
  | { kind: 'written'; revision: string; updatedAt: string }
  | { kind: 'revision-conflict'; currentRevision: string }
  | { kind: 'denied' | 'invalid-request' | 'invalid-state' | 'dependency-unavailable' };

const mysqlTime = (instant: string) => instant.slice(0, -1).replace('T', ' ');

// Field-free disposable candidate only. Do not mount as an HTTP command or
// reuse for a migrated schema until field confirmation and cleanup are integrated.
export async function rehearseFileRemoval(
  pool: Pool,
  session: SessionIdentity,
  input: unknown,
): Promise<RemovalOutcome> {
  if (process.env.CI !== 'true') return { kind: 'dependency-unavailable' };
  const parsed = fileRemovalInput.safeParse(input);
  if (!parsed.success) return { kind: 'invalid-request' };
  const { documentId, fileId, expectedRevision } = parsed.data;

  const result = await withAccountAuthority(
    pool,
    { userId: session.userId, session },
    async ({ db, connection }): Promise<RemovalOutcome> => {
      const schema = await sql<{ name: string; fields: string }>`
        SELECT DATABASE() AS name, CAST(COUNT(*) AS CHAR) AS fields
        FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME IN ('field','radio_group','field_value')
      `.execute(db);
      if (
        schema.rows[0]?.name !== 'mudra_combined_fresh_test' ||
        schema.rows[0]?.fields !== '0'
      ) {
        return { kind: 'dependency-unavailable' };
      }

      const verified = await sql`SELECT id FROM \`user\` WHERE id = ${session.userId}
        AND BINARY id = BINARY ${session.userId} AND emailVerified = 1 FOR UPDATE`.execute(db);
      if (verified.rows.length !== 1) return { kind: 'denied' };

      const live = await readActiveV2(db, 'admission');
      assertEffectivePolicyV2(live.limits);
      const locked = await sql<{
        revision: string;
        eligible: number;
        config_revision: string | null;
        days: number | null;
        purge_at: string | null;
      }>`SELECT CAST(revision AS CHAR) AS revision,
        status = 'DRAFT' AND activated_at IS NULL AND purge_started_at IS NULL
          AND purge_at > UTC_TIMESTAMP(3) AS eligible,
        CAST(retention_config_revision AS CHAR) AS config_revision, retention_days AS days,
        CONCAT(LEFT(DATE_FORMAT(purge_at, '%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS purge_at
        FROM document WHERE id = ${documentId}
          AND BINARY owner_id = BINARY ${session.userId} FOR UPDATE`.execute(db);
      const draft = locked.rows[0];
      if (!draft) return { kind: 'denied' };
      if (
        draft.eligible !== 1 ||
        !draft.config_revision ||
        draft.days === null ||
        !draft.purge_at
      ) {
        return { kind: 'invalid-state' };
      }

      const files = await sql<{
        id: string;
        position: number;
        object_id: string;
        page_count: number;
      }>`SELECT id, position, object_id, page_count FROM document_file
        WHERE document_id = ${documentId} ORDER BY position FOR UPDATE`.execute(db);
      const plan = planFileRemoval(files.rows, fileId);
      if (!plan) return { kind: 'denied' };
      if (draft.revision !== expectedRevision) {
        return { kind: 'revision-conflict', currentRevision: draft.revision };
      }
      if (draft.revision === maximumRevision) throw new Error('Document revision exhausted');
      // The initial schema has no approved field persistence or empty-draft
      // lifecycle handoff. Keep last-file removal outside this rehearsal.
      if (files.rows.length === 1) return { kind: 'dependency-unavailable' };

      const file = files.rows.find((row) => row.id === fileId)!;
      const pages = await sql<{ id: string; source_page_index: number }>`
        SELECT id, source_page_index FROM document_page WHERE document_id = ${documentId}
          AND file_id = ${fileId} ORDER BY source_page_index FOR UPDATE`.execute(db);
      if (
        pages.rows.length !== file.page_count ||
        pages.rows.some((page, index) => page.source_page_index !== index)
      ) {
        throw new Error('Document pages require reconciliation');
      }
      const object = await sql<{ bytes: string }>`
        SELECT CAST(byte_size AS CHAR) AS bytes FROM storage_object
        WHERE id = ${file.object_id} AND kind = 'ORIGINAL' AND state = 'VERIFIED'
          AND byte_size > 0 AND sha256 IS NOT NULL FOR UPDATE`.execute(db);
      const bytes = Number(object.rows[0]?.bytes);
      if (!Number.isSafeInteger(bytes) || bytes < 1) {
        throw new Error('Document object requires reconciliation');
      }

      if (!(await readLockedSessionClock(connection, session))) return { kind: 'denied' };
      const clock = await sql<{ now: string }>`SELECT
        CONCAT(LEFT(DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%f'),23),'Z') AS now
        FROM document WHERE id = ${documentId} AND purge_started_at IS NULL
          AND purge_at > UTC_TIMESTAMP(3) FOR UPDATE`.execute(db);
      const now = clock.rows[0]?.now;
      if (!now) return { kind: 'invalid-state' };
      const time = mysqlTime(now);
      const before = await readUsage(db, documentId, session.userId, time);
      const pin = advanceDraftRetention(
        { configRevision: draft.config_revision, days: draft.days, purgeAt: draft.purge_at },
        now,
      );
      const removedPages = await sql`DELETE FROM document_page
        WHERE document_id = ${documentId} AND file_id = ${fileId}`.execute(db);
      if (removedPages.numAffectedRows !== BigInt(file.page_count)) {
        throw new Error('Page removal unavailable');
      }
      const removedFile = await sql`DELETE FROM document_file
        WHERE document_id = ${documentId} AND id = ${fileId}`.execute(db);
      if (removedFile.numAffectedRows !== 1n) throw new Error('File removal unavailable');

      for (const shift of plan.shifts) {
        const moved = await sql`UPDATE document_file SET position = ${shift.to}
          WHERE document_id = ${documentId} AND id = ${shift.id}
            AND position = ${shift.from}`.execute(db);
        if (moved.numAffectedRows !== 1n) throw new Error('File position unavailable');
      }

      const after = await readUsage(db, documentId, session.userId, time);
      if (
        after.acceptedFiles !== before.acceptedFiles - 1 ||
        after.acceptedPages !== before.acceptedPages - file.page_count ||
        after.acceptedBytes !== before.acceptedBytes - bytes ||
        after.reservedFiles !== before.reservedFiles ||
        after.reservedBytes !== before.reservedBytes
      ) {
        throw new Error('Document quota requires reconciliation');
      }

      // Keep the storage object and upload replay record; only a separate
      // reference-aware cleanup owner may decide physical object eligibility.
      const revision = (BigInt(draft.revision) + 1n).toString();
      const updated = await sql`UPDATE document SET revision = ${revision},
        last_meaningful_at = ${time}, updated_at = ${time}, purge_at = ${mysqlTime(pin.purgeAt)}
        WHERE id = ${documentId} AND revision = CAST(${draft.revision} AS UNSIGNED)
          AND purge_started_at IS NULL AND purge_at > UTC_TIMESTAMP(3)`.execute(db);
      if (updated.numAffectedRows !== 1n || !(await readLockedSessionClock(connection, session))) {
        throw new Error('Document revision unavailable');
      }
      return { kind: 'written', revision, updatedAt: now };
    },
  );
  return result.kind === 'denied' ? result : result.value;
}
