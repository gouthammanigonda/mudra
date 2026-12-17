import { sql, type Migration } from 'kysely';

export const uploadIdempotencyKey = '0020_upload_idempotency_record';

// UP-I01 only allocates this key for the disposable combined provider.
export const uploadIdempotencyMigration: Migration = {
  async up(db) {
    await sql`CREATE TABLE idempotency_record (
      id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      document_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
      scope_digest BINARY(32) NOT NULL,
      operation VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      key_digest BINARY(32) NOT NULL,
      request_fingerprint BINARY(32) NOT NULL,
      result_ref JSON NULL,
      created_at DATETIME(3) NOT NULL,
      expires_at DATETIME(3) NOT NULL,
      PRIMARY KEY (id),
      UNIQUE KEY idempotency_scope_operation_key_uk (scope_digest, operation, key_digest),
      INDEX idempotency_expiry_idx (expires_at),
      CONSTRAINT idempotency_document_fk FOREIGN KEY (document_id) REFERENCES document (id)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
      CONSTRAINT chk_idempotency_window CHECK (expires_at > created_at),
      CONSTRAINT chk_idempotency_upload_result CHECK (
        operation NOT IN ('upload-first', 'upload-additional') OR (
          document_id IS NOT NULL AND result_ref IS NOT NULL AND
          JSON_STORAGE_SIZE(result_ref) <= 1024 AND JSON_SCHEMA_VALID(
            '{"type":"object","required":["fileId","revision","duplicateWarning"],"additionalProperties":false,"properties":{"fileId":{"type":"string","pattern":"^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-4[0-9A-Fa-f]{3}-[89ABab][0-9A-Fa-f]{3}-[0-9A-Fa-f]{12}$"},"revision":{"type":"string","pattern":"^[1-9][0-9]{0,19}$"},"duplicateWarning":{"type":"boolean"}}}',
            result_ref
          ) AND (
            CHAR_LENGTH(JSON_UNQUOTE(JSON_EXTRACT(result_ref, '$.revision'))) < 20 OR
            BINARY JSON_UNQUOTE(JSON_EXTRACT(result_ref, '$.revision')) <= BINARY '18446744073709551615'
          )
        )
      )
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`.execute(db);
  },
};
