import { Migrator, sql, type Migration, type MigrationProvider } from 'kysely';
import type { createDatabase } from './database.js';
import { identitySchema } from './identity-schema.js';

// MySQL DDL is not transactional. Each table is a separate forward migration.
// Fail closed on drift; inspect and repair a partially applied migration before retry.
function createIdentityTable(ddl: string): Migration {
  return {
    async up(db) {
      await sql.raw(ddl).execute(db);
    },
  };
}

// Register reviewed migrations here in sortable order. Auth schema comes first.
export const reviewedMigrations: MigrationProvider = {
  async getMigrations() {
    return {
      '0001_identity_user': createIdentityTable(identitySchema.user),
      '0002_identity_account': createIdentityTable(identitySchema.account),
      '0003_identity_session': createIdentityTable(identitySchema.session),
      '0004_identity_verification': createIdentityTable(identitySchema.verification),
      '0005_rate_limit_counter': {
        async up(db) {
          await sql`CREATE TABLE rate_limit_counter (
            policy VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            scope_digest BINARY(32) NOT NULL,
            window_start DATETIME(3) NOT NULL,
            count INT UNSIGNED NOT NULL,
            expires_at DATETIME(3) NOT NULL,
            PRIMARY KEY (policy, scope_digest, window_start),
            INDEX rate_limit_expiry_idx (expires_at)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);
        },
      },
      '0006_identity_token_gate': {
        async up(db) {
          await sql`CREATE TABLE identity_token_gate (
            user_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
            purpose VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            token_digest BINARY(32) NOT NULL,
            issued_at DATETIME(3) NOT NULL,
            expires_at DATETIME(3) NOT NULL,
            consumed_at DATETIME(3) NULL,
            PRIMARY KEY (user_id, purpose),
            UNIQUE KEY identity_token_digest_uk (token_digest),
            INDEX identity_token_expiry_idx (expires_at),
            CONSTRAINT identity_token_user_fk FOREIGN KEY (user_id) REFERENCES \`user\` (id)
              ON DELETE RESTRICT ON UPDATE RESTRICT,
            CHECK (purpose IN ('VERIFY_EMAIL', 'RESET_PASSWORD'))
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`.execute(db);
        },
      },
    };
  },
};

export async function migrateDatabase(
  db: ReturnType<typeof createDatabase>,
  provider: MigrationProvider = reviewedMigrations,
) {
  const result = await new Migrator({ db, provider }).migrateToLatest();
  if (result.error || result.results?.some((entry) => entry.status === 'Error')) {
    throw new Error('Database migration failed; inspect controlled migration evidence');
  }
  return result.results ?? [];
}
