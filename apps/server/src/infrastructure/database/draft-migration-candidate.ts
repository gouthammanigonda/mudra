import { sql, type MigrationProvider } from 'kysely';

// Candidate only. The registered provider does not include these keys.
export const draftCandidateProvider: MigrationProvider = {
  async getMigrations() {
    return {
      '0024_recipient': {
        async up(db) {
          await sql`CREATE TABLE recipient (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  document_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  linked_user_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NULL,
  account_binding_state VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL,
  email_normalized VARCHAR(254) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
  role VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  slot INT UNSIGNED NOT NULL,
  progress VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  viewed_at DATETIME(3) NULL,
  started_at DATETIME(3) NULL,
  signed_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL,
  UNIQUE KEY recipient_document_id_uk (document_id, id),
  UNIQUE KEY recipient_email_uk (document_id, email_normalized),
  UNIQUE KEY recipient_slot_uk (document_id, slot),
  KEY recipient_email_idx (email_normalized, document_id),
  KEY recipient_linked_user_idx (linked_user_id),
  CONSTRAINT recipient_document_fk FOREIGN KEY (document_id) REFERENCES document (id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT recipient_user_fk FOREIGN KEY (linked_user_id) REFERENCES \`user\` (id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CHECK (role IN ('SIGNER', 'VIEWER')),
  CHECK (slot BETWEEN 1 AND 10),
  CHECK (account_binding_state IN ('NEVER_LINKED', 'LINKED', 'DETACHED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`.execute(db);
        },
      },
      '0025_radio_group': {
        async up(db) {
          await sql`CREATE TABLE radio_group (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  document_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  recipient_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  label VARCHAR(120) NULL,
  required BOOLEAN NOT NULL,
  UNIQUE KEY radio_group_recipient_id_uk (document_id, recipient_id, id),
  CONSTRAINT radio_group_recipient_fk FOREIGN KEY (document_id, recipient_id)
    REFERENCES recipient (document_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CHECK (required IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`.execute(db);
        },
      },
      '0026_field': {
        async up(db) {
          await sql`CREATE TABLE field (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  document_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  page_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  recipient_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  radio_group_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  type VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  x DECIMAL(18,6) NOT NULL,
  y DECIMAL(18,6) NOT NULL,
  width DECIMAL(18,6) NOT NULL,
  height DECIMAL(18,6) NOT NULL,
  required BOOLEAN NOT NULL,
  label VARCHAR(120) NULL,
  properties JSON NOT NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  UNIQUE KEY field_recipient_id_uk (document_id, recipient_id, id),
  KEY field_page_idx (document_id, page_id),
  KEY field_group_idx (document_id, recipient_id, radio_group_id),
  CONSTRAINT field_page_fk FOREIGN KEY (document_id, page_id)
    REFERENCES document_page (document_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT field_recipient_fk FOREIGN KEY (document_id, recipient_id)
    REFERENCES recipient (document_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT field_group_fk FOREIGN KEY (document_id, recipient_id, radio_group_id)
    REFERENCES radio_group (document_id, recipient_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CHECK (type IN ('SIGNATURE', 'INITIALS', 'NAME', 'DATE', 'EMAIL', 'TEXT', 'CHECKBOX', 'RADIO')),
  CHECK (width > 0 AND height > 0),
  CHECK (required IN (0, 1)),
  CHECK (JSON_TYPE(properties) = 'OBJECT')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`.execute(db);
        },
      },
    };
  },
};
