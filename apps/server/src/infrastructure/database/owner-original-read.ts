import { sql } from 'kysely';
import type { Pool } from 'mysql2';
import { z } from 'zod';
import {
  verifyObjectIdentity,
  verifyObjectReceipt,
  type ObjectIdentity,
  type PrivateObjectReceipt,
} from '../../domains/documents/private-object.js';
import { withRetryableAccountAuthority } from './transaction-retry.js';
import {
  readLockedSessionClock,
  type SessionIdentity,
} from '../../domains/identity/session-activity.js';
import { seedLimits } from '../../domains/runtime-config/limits.js';

const id = z.uuidv4().regex(/^[0-9a-f-]+$/);

type OriginalRead =
  | { kind: 'available'; identity: ObjectIdentity; receipt: PrivateObjectReceipt }
  | { kind: 'denied' }
  | { kind: 'unavailable' };

// WP-0403 internal draft-only projection. The caller has authenticated an account
// cookie; this is neither a reusable authorization token nor a public response.
export async function resolveOwnerDraftOriginal(
  pool: Pool,
  session: SessionIdentity,
  documentId: string,
  fileId: string,
): Promise<OriginalRead> {
  if (!id.safeParse(documentId).success || !id.safeParse(fileId).success) {
    return { kind: 'denied' };
  }
  const result = await withRetryableAccountAuthority(
    pool,
    { userId: session.userId, session, isolationLevel: 'READ COMMITTED' },
    async ({ db, connection }): Promise<OriginalRead> => {
      const verified = await sql`SELECT id FROM \`user\` WHERE id = ${session.userId}
        AND BINARY id = BINARY ${session.userId} AND emailVerified = 1 FOR UPDATE`.execute(db);
      if (verified.rows.length !== 1) return { kind: 'denied' };

      // Lock parent, exact scoped file, then object. No provider I/O under these locks.
      const readParent = () =>
        sql`SELECT id FROM document WHERE id = ${documentId}
          AND BINARY owner_id = BINARY ${session.userId}
          AND status = 'DRAFT' AND activated_at IS NULL AND purge_started_at IS NULL
          AND retention_config_revision IS NOT NULL AND retention_days IS NOT NULL
          AND purge_at > UTC_TIMESTAMP(3) FOR UPDATE`.execute(db);
      if ((await readParent()).rows.length !== 1) return { kind: 'denied' };
      const file = await sql<{ object_id: string }>`SELECT object_id FROM document_file
        WHERE document_id = ${documentId} AND id = ${fileId} FOR UPDATE`.execute(db);
      if (file.rows.length !== 1) return { kind: 'denied' };
      const object = await sql<{
        id: string;
        object_key: string;
        bytes: string;
        sha: string;
      }>`SELECT id, object_key, CAST(byte_size AS CHAR) AS bytes, LOWER(HEX(sha256)) AS sha
        FROM storage_object WHERE id = ${file.rows[0]!.object_id}
          AND kind = 'ORIGINAL' AND state = 'VERIFIED' AND content_type = 'application/pdf'
          AND verified_at IS NOT NULL AND delete_after IS NULL FOR UPDATE`.execute(db);

      // A lock wait may cross retention or session expiry; recheck before returning metadata.
      if (
        (await readParent()).rows.length !== 1 ||
        !(await readLockedSessionClock(connection, session))
      ) {
        return { kind: 'denied' };
      }
      if (object.rows.length !== 1) return { kind: 'unavailable' };
      const row = object.rows[0]!;
      try {
        return {
          kind: 'available',
          identity: verifyObjectIdentity({ id: row.id, kind: 'ORIGINAL', key: row.object_key }),
          receipt: verifyObjectReceipt(
            { byteLength: Number(row.bytes), sha256: row.sha },
            seedLimits.maxPdfBytesPerRequest,
          ),
        };
      } catch {
        return { kind: 'unavailable' };
      }
    },
  );
  return result.kind === 'authorized' ? result.value : { kind: 'denied' };
}
