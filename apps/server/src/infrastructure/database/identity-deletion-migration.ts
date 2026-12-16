import { sql, type Migration } from 'kysely';

// DEL-P03 isolated DDL candidate. Not registered in any runtime migration
// provider until real MySQL compatibility, restore-ledger and admission
// feasibility checks pass. Preserve the generated Better Auth schema.
export const identityDeletionChallengeMigration: Migration = {
  async up(db) {
    await sql`CREATE TABLE identity_delete_challenge (
      user_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
      session_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
      challenge_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      code_digest BINARY(32) NOT NULL,
      expires_at DATETIME(3) NOT NULL,
      failed_attempts TINYINT UNSIGNED NOT NULL,
      issued_at DATETIME(3) NOT NULL,
      PRIMARY KEY (user_id),
      INDEX identity_delete_expiry_idx (expires_at),
      CONSTRAINT identity_delete_user_fk FOREIGN KEY (user_id) REFERENCES \`user\` (id)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
      CHECK (failed_attempts BETWEEN 0 AND 5),
      CHECK (expires_at > issued_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`.execute(db);
  },
};
