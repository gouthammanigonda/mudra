// Reviewed Better Auth 1.7.29 core DDL from disposable MySQL CI run 47689967826.
// Preserve exact library-owned types, indexes, defaults and collation.
export const identitySchema = {
  user: `CREATE TABLE \`user\` (
  \`id\` varchar(36) NOT NULL,
  \`name\` varchar(255) NOT NULL,
  \`email\` varchar(255) NOT NULL,
  \`emailVerified\` tinyint(1) NOT NULL,
  \`image\` text,
  \`createdAt\` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`email\` (\`email\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
  account: `CREATE TABLE \`account\` (
  \`id\` varchar(36) NOT NULL,
  \`accountId\` text NOT NULL,
  \`providerId\` text NOT NULL,
  \`userId\` varchar(36) NOT NULL,
  \`accessToken\` text,
  \`refreshToken\` text,
  \`idToken\` text,
  \`accessTokenExpiresAt\` timestamp(3) NULL DEFAULT NULL,
  \`refreshTokenExpiresAt\` timestamp(3) NULL DEFAULT NULL,
  \`scope\` text,
  \`password\` text,
  \`createdAt\` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` timestamp(3) NOT NULL,
  PRIMARY KEY (\`id\`),
  KEY \`account_userId_idx\` (\`userId\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
  session: `CREATE TABLE \`session\` (
  \`id\` varchar(36) NOT NULL,
  \`expiresAt\` timestamp(3) NOT NULL,
  \`token\` varchar(255) NOT NULL,
  \`createdAt\` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` timestamp(3) NOT NULL,
  \`ipAddress\` text,
  \`userAgent\` text,
  \`userId\` varchar(36) NOT NULL,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`token\` (\`token\`),
  KEY \`session_userId_idx\` (\`userId\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
  verification: `CREATE TABLE \`verification\` (
  \`id\` varchar(36) NOT NULL,
  \`identifier\` varchar(255) NOT NULL,
  \`value\` text NOT NULL,
  \`expiresAt\` timestamp(3) NOT NULL,
  \`createdAt\` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (\`id\`),
  KEY \`verification_identifier_idx\` (\`identifier\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
} as const;
