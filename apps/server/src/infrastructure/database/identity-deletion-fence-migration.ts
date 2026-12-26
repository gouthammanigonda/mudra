import { sql, type Migration } from 'kysely';

// Candidate DDL for the disposable rehearsal only. The permanent ID is under review.
export const identityDeletionFenceMigration: Migration = {
  async up(db) {
    await sql`CREATE TABLE identity_delete_fence (
      user_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
      intent_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      prepared_at DATETIME(3) NOT NULL,
      PRIMARY KEY (user_id),
      UNIQUE KEY identity_delete_fence_intent_uk (intent_id),
      CONSTRAINT identity_delete_fence_user_fk FOREIGN KEY (user_id) REFERENCES \`user\` (id)
        ON DELETE RESTRICT ON UPDATE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`.execute(db);
  },
};
