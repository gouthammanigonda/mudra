// Approved THEME-DB v0.1 DDL; keys below are disposable rehearsal allocations only.
export const themeMigrationKeys = ['0021_custom_theme', '0022_theme_preference'] as const;

export const themeTableDdl = {
  customTheme: `CREATE TABLE custom_theme (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    user_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
    name VARCHAR(40) NOT NULL,
    name_normalized VARCHAR(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NOT NULL,
    base_preset VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    schema_version INT UNSIGNED NOT NULL,
    revision BIGINT UNSIGNED NOT NULL,
    tokens JSON NOT NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    UNIQUE KEY theme_user_id_uk (user_id, id),
    UNIQUE KEY theme_user_name_uk (user_id, name_normalized),
    CONSTRAINT theme_user_fk FOREIGN KEY (user_id) REFERENCES \`user\` (id)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CHECK (base_preset IN ('Light','Dark','Voltage','Ultraviolet','Afterglow')),
    CHECK (schema_version = 1 AND revision > 0),
    CHECK (JSON_TYPE(tokens) = 'OBJECT')
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
  preference: `CREATE TABLE theme_preference (
    user_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL PRIMARY KEY,
    mode VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    preset_id VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NULL,
    custom_theme_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    revision BIGINT UNSIGNED NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    CONSTRAINT theme_preference_user_fk FOREIGN KEY (user_id) REFERENCES \`user\` (id)
      ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT theme_preference_custom_fk FOREIGN KEY (user_id, custom_theme_id)
      REFERENCES custom_theme (user_id, id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CHECK (revision > 0),
    CHECK (
      (mode = 'SYSTEM' AND preset_id IS NULL AND custom_theme_id IS NULL)
      OR (mode = 'PRESET' AND preset_id IS NOT NULL
        AND preset_id IN ('Light','Dark','Voltage','Ultraviolet','Afterglow')
        AND custom_theme_id IS NULL)
      OR (mode = 'CUSTOM' AND preset_id IS NULL AND custom_theme_id IS NOT NULL)
    )
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
} as const;
