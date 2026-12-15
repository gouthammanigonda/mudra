import { sql, type Migration, type MigrationProvider } from 'kysely';
import { runtimeConfigMigrations } from './runtime-config-migrations.js';

function createTable(ddl: string): Migration {
  return {
    async up(db) {
      await sql.raw(ddl).execute(db);
    },
  };
}

// UPLOAD-SCHEMA v0.2: isolated migration candidates, not registered in the CLI.
// Names 0011–0015 are disposable rehearsal IDs only; 0010 is left available
// for the deletion track. Reconcile the complete ordered provider before release.
const documentTables = {
  '0011_document': createTable(`CREATE TABLE document (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    owner_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL,
    title VARCHAR(120) NULL,
    message VARCHAR(1000) NULL,
    status VARCHAR(32) NOT NULL,
    revision BIGINT UNSIGNED NOT NULL,
    resume_step INT UNSIGNED NOT NULL,
    archived_at DATETIME(3) NULL,
    activated_at DATETIME(3) NULL,
    expires_at DATETIME(3) NULL,
    terminal_at DATETIME(3) NULL,
    first_failed_at DATETIME(3) NULL,
    purge_at DATETIME(3) NULL,
    purge_started_at DATETIME(3) NULL,
    purge_generation BIGINT UNSIGNED NOT NULL,
    finalization_generation BIGINT UNSIGNED NOT NULL,
    cancellation_reason VARCHAR(500) NULL,
    last_meaningful_at DATETIME(3) NOT NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    INDEX doc_owner_archive_idx (owner_id, archived_at, last_meaningful_at, id),
    INDEX doc_owner_status_idx (owner_id, status, created_at, id),
    INDEX doc_expiry_idx (status, expires_at, id),
    INDEX doc_purge_idx (purge_at, id),
    CONSTRAINT doc_owner_fk FOREIGN KEY (owner_id) REFERENCES \`user\` (id)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CHECK (status IN ('DRAFT','AWAITING','PARTIAL','FINALIZING','COMPLETED','CANCELLED','EXPIRED','FINALIZATION_FAILED')),
    CHECK (resume_step BETWEEN 1 AND 4),
    CHECK (archived_at IS NULL OR status IN ('COMPLETED','CANCELLED'))
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`),
  '0012_storage_object': createTable(`CREATE TABLE storage_object (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    object_key VARCHAR(512) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    kind VARCHAR(24) NOT NULL,
    state VARCHAR(24) NOT NULL,
    byte_size BIGINT UNSIGNED NULL,
    sha256 BINARY(32) NULL,
    content_type VARCHAR(100) NULL,
    created_at DATETIME(3) NOT NULL,
    verified_at DATETIME(3) NULL,
    delete_after DATETIME(3) NULL,
    UNIQUE KEY storage_key_uk (object_key),
    INDEX storage_cleanup_idx (state, delete_after, id),
    CHECK (kind IN ('ORIGINAL','MARK','FINAL')),
    CHECK (state IN ('STAGED','VERIFIED','DELETING')),
    CHECK (state <> 'VERIFIED' OR (byte_size IS NOT NULL AND sha256 IS NOT NULL))
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`),
  '0013_upload_reservation': createTable(`CREATE TABLE upload_reservation (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    owner_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
    document_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    object_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    reserved_bytes INT UNSIGNED NOT NULL,
    state VARCHAR(24) NOT NULL,
    config_revision BIGINT UNSIGNED NOT NULL,
    limits_schema_version SMALLINT UNSIGNED NOT NULL,
    limits_json JSON NOT NULL,
    expires_at DATETIME(3) NOT NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    UNIQUE KEY reservation_object_uk (object_id),
    INDEX reservation_owner_idx (owner_id, state, expires_at),
    INDEX reservation_document_idx (document_id, state, expires_at),
    INDEX reservation_expiry_idx (state, expires_at),
    CONSTRAINT reservation_owner_fk FOREIGN KEY (owner_id) REFERENCES \`user\` (id)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT reservation_document_fk FOREIGN KEY (document_id) REFERENCES document (id)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT reservation_object_fk FOREIGN KEY (object_id) REFERENCES storage_object (id)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CHECK (reserved_bytes BETWEEN 1 AND 25000000),
    CHECK (config_revision > 0 AND limits_schema_version > 0),
    CHECK (JSON_TYPE(limits_json) = 'OBJECT')
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`),
  '0014_document_file': createTable(`CREATE TABLE document_file (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    document_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    object_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    filename VARCHAR(255) NOT NULL,
    position INT UNSIGNED NOT NULL,
    page_count INT UNSIGNED NOT NULL,
    created_at DATETIME(3) NOT NULL,
    UNIQUE KEY file_document_id_uk (document_id, id),
    UNIQUE KEY file_position_uk (document_id, position),
    INDEX file_object_idx (object_id),
    CONSTRAINT file_document_fk FOREIGN KEY (document_id) REFERENCES document (id)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT file_object_fk FOREIGN KEY (object_id) REFERENCES storage_object (id)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CHECK (page_count BETWEEN 1 AND 50)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`),
  '0015_document_page': createTable(`CREATE TABLE document_page (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    document_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    file_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    source_page_index INT UNSIGNED NOT NULL,
    media_x DECIMAL(18,6) NOT NULL,
    media_y DECIMAL(18,6) NOT NULL,
    media_width DECIMAL(18,6) NOT NULL,
    media_height DECIMAL(18,6) NOT NULL,
    crop_x DECIMAL(18,6) NOT NULL,
    crop_y DECIMAL(18,6) NOT NULL,
    crop_width DECIMAL(18,6) NOT NULL,
    crop_height DECIMAL(18,6) NOT NULL,
    rotation SMALLINT UNSIGNED NOT NULL,
    user_unit DECIMAL(18,6) NOT NULL,
    UNIQUE KEY page_document_id_uk (document_id, id),
    UNIQUE KEY page_source_uk (file_id, source_page_index),
    CONSTRAINT page_file_fk FOREIGN KEY (document_id, file_id)
      REFERENCES document_file (document_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CHECK (media_width > 0 AND media_height > 0 AND crop_width > 0 AND crop_height > 0 AND user_unit > 0),
    CHECK (rotation IN (0,90,180,270))
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`),
};

export const documentRehearsalMigrations: MigrationProvider = {
  async getMigrations() {
    return { ...(await runtimeConfigMigrations.getMigrations()), ...documentTables };
  },
};
