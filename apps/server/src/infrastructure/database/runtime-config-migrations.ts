import { sql, type MigrationProvider } from 'kysely';
import { initialLimits, limitsSchemaVersion } from '../../domains/runtime-config/limits.js';
import { reviewedMigrations } from './migrations.js';

// Only the disposable prototype selects this provider. The normal migration CLI uses the identity baseline.
export const runtimeConfigMigrations: MigrationProvider = {
  async getMigrations() {
    return {
      ...(await reviewedMigrations.getMigrations()),
      '0007_runtime_product_config': {
        async up(db) {
          await sql`CREATE TABLE runtime_product_config (
            id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
            schema_version SMALLINT UNSIGNED NOT NULL,
            revision BIGINT UNSIGNED NOT NULL,
            limits_json JSON NOT NULL,
            updated_at DATETIME(3) NOT NULL,
            CONSTRAINT chk_runtime_config_singleton CHECK (id = 1),
            CONSTRAINT chk_runtime_config_version CHECK (schema_version > 0 AND revision > 0),
            CONSTRAINT chk_runtime_config_object CHECK (JSON_TYPE(limits_json) = 'OBJECT')
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`.execute(db);
        },
      },
      '0008_runtime_product_config_history': {
        async up(db) {
          await sql`CREATE TABLE runtime_product_config_history (
            revision BIGINT UNSIGNED NOT NULL PRIMARY KEY,
            schema_version SMALLINT UNSIGNED NOT NULL,
            actor_user_id VARCHAR(36) COLLATE utf8mb4_0900_bin NULL,
            changed_at DATETIME(3) NOT NULL,
            previous_limits_json JSON NULL,
            new_limits_json JSON NOT NULL,
            CONSTRAINT chk_runtime_history_version CHECK (schema_version > 0 AND revision > 0),
            CONSTRAINT chk_runtime_history_shape CHECK (
              JSON_TYPE(new_limits_json) = 'OBJECT'
              AND (
                (revision = 1 AND actor_user_id IS NULL AND previous_limits_json IS NULL)
                OR
                (revision > 1 AND actor_user_id IS NOT NULL AND previous_limits_json IS NOT NULL
                  AND JSON_TYPE(previous_limits_json) = 'OBJECT')
              )
            )
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`.execute(db);
        },
      },
      '0009_runtime_product_config_v1_seed': {
        async up(db) {
          const seed = JSON.stringify(initialLimits);
          await db.transaction().execute(async (tx) => {
            await sql`INSERT INTO runtime_product_config
              (id, schema_version, revision, limits_json, updated_at)
              VALUES (1, ${limitsSchemaVersion}, 1, ${seed}, UTC_TIMESTAMP(3))`.execute(tx);
            await sql`INSERT INTO runtime_product_config_history
              (revision, schema_version, actor_user_id, changed_at, previous_limits_json, new_limits_json)
              SELECT revision, schema_version, NULL, updated_at, NULL, limits_json
              FROM runtime_product_config WHERE id = 1`.execute(tx);
          });
        },
      },
    };
  },
};
