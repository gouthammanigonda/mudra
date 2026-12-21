import { sql, type Kysely } from 'kysely';

// Reviewed disposable DDL. It is intentionally absent from the migration registry.
export async function installCleanupJobTrialSchema(db: Kysely<unknown>) {
  await sql`CREATE TABLE job (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 document_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 type VARCHAR(32) NOT NULL, logical_key VARCHAR(191) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
 payload JSON NOT NULL, state VARCHAR(24) NOT NULL, run_at DATETIME(3) NOT NULL,
 lease_until DATETIME(3) NULL, lease_owner VARCHAR(80) NULL,
 fence BIGINT UNSIGNED NOT NULL, attempt INT UNSIGNED NOT NULL, max_attempts INT UNSIGNED NOT NULL,
 error_code VARCHAR(80) NULL, created_at DATETIME(3) NOT NULL, updated_at DATETIME(3) NOT NULL,
 INDEX job_due_idx (state,run_at,id), INDEX job_lease_idx (state,lease_until,id), INDEX job_document_idx (document_id,state),
 FOREIGN KEY (document_id) REFERENCES document(id)
 ) ENGINE=InnoDB`.execute(db);
}
