import { sql } from 'kysely';
import type { RuntimeConfigDb } from './runtime-config-repository.js';

// Forward DDL for disposable rehearsal, not a registered migration.
// MySQL DDL is nontransactional; inspect exact schema/ledger after any failure.
export async function extendRetentionHistoryCheck(db: RuntimeConfigDb) {
  await sql`ALTER TABLE runtime_product_config_history
    DROP CHECK chk_runtime_history_shape,
    ADD CONSTRAINT chk_runtime_history_shape CHECK (
      JSON_TYPE(new_limits_json) = 'OBJECT' AND (
        (revision = 1 AND schema_version = 1 AND actor_user_id IS NULL
          AND previous_limits_json IS NULL)
        OR
        (revision > 1 AND previous_limits_json IS NOT NULL
          AND JSON_TYPE(previous_limits_json) = 'OBJECT' AND (
            (schema_version IN (1, 2) AND actor_user_id IS NOT NULL)
            OR (schema_version = 2 AND actor_user_id IS NULL)
          ))
      )
    )`.execute(db);
}

export async function addRetentionPinColumns(db: RuntimeConfigDb) {
  await sql`ALTER TABLE document
    ADD COLUMN retention_config_revision BIGINT UNSIGNED NULL,
    ADD COLUMN retention_days SMALLINT UNSIGNED NULL,
    ADD CONSTRAINT chk_document_retention_pin CHECK (
      (retention_config_revision IS NULL AND retention_days IS NULL)
      OR
      (retention_config_revision IS NOT NULL AND retention_days IS NOT NULL
        AND retention_config_revision > 0 AND retention_days > 0)
    )`.execute(db);
}
