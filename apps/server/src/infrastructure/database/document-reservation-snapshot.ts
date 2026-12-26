import { sql } from 'kysely';
import {
  limitsSchemaVersion,
  parseSnapshot,
  type Snapshot,
} from '../../domains/runtime-config/limits.js';
import type { RuntimeConfigDb } from './runtime-config-repository.js';

// Read only the pinned snapshot. This does not establish owner authority,
// reservation validity, or permission to accept an upload.
export async function readReservationSnapshot(
  db: RuntimeConfigDb,
  reservationId: string,
): Promise<Snapshot> {
  const { rows } = await sql<{
    config_revision: string;
    limits_schema_version: number;
    limits_json: unknown;
  }>`SELECT CAST(config_revision AS CHAR) AS config_revision, limits_schema_version,
      CASE WHEN JSON_STORAGE_SIZE(limits_json) <= 1024 THEN limits_json END AS limits_json
    FROM upload_reservation WHERE id = ${reservationId}`.execute(db);
  const row = rows[0];
  if (!row || row.limits_schema_version !== limitsSchemaVersion)
    throw new Error('Invalid reservation policy snapshot');
  return parseSnapshot(
    {
      revision: row.config_revision,
      limits: typeof row.limits_json === 'string' ? JSON.parse(row.limits_json) : row.limits_json,
    },
    () => {},
  );
}
