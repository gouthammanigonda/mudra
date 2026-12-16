import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { AccountAuthorityScope } from '../../domains/identity/account-authority.js';

type Db = AccountAuthorityScope['db'];
export type IdempotencyIdentity = Readonly<{
  operation: string;
  scopeDigest: string;
  keyDigest: string;
}>;
export type IdempotencyDigests = IdempotencyIdentity &
  Readonly<{ requestFingerprint: string }>;

const digest = /^[0-9a-f]{64}$/;
function validateIdentity(identity: IdempotencyIdentity) {
  if (
    !/^[a-z0-9_-]{1,48}$/.test(identity.operation) ||
    !digest.test(identity.scopeDigest) ||
    !digest.test(identity.keyDigest)
  ) {
    throw new Error('Invalid idempotency identity');
  }
}

// Transaction participants only. Callers must hold current account authority
// and acquire domain resource locks in their approved order. These functions
// do not establish authorization, decide replay permission or retry a write.
// Domain-specific strict reference validation is mandatory before insertion
// and after readback; never pass a response body, raw key or personal data.
export type IdempotencyRecordRow = {
  id: string;
  document_id: string | null;
  fingerprint: string;
  result_ref: unknown;
  live: number;
};

export async function lookupIdempotencyRecord(
  db: Db,
  digests: IdempotencyIdentity,
  lock: boolean,
) {
  validateIdentity(digests);
  const suffix = lock ? sql`FOR UPDATE` : sql``;
  const result = await sql<IdempotencyRecordRow>`SELECT id, document_id,
    LOWER(HEX(request_fingerprint)) AS fingerprint,
    CASE WHEN JSON_STORAGE_SIZE(result_ref) <= 1024 THEN result_ref END AS result_ref,
    expires_at > UTC_TIMESTAMP(3) AS live
    FROM idempotency_record WHERE scope_digest = UNHEX(${digests.scopeDigest})
      AND operation = ${digests.operation} AND key_digest = UNHEX(${digests.keyDigest}) ${suffix}`.execute(
    db,
  );
  if (result.rows.length > 1) throw new Error('Invalid idempotency result state');
  return result.rows[0];
}

export async function insertIdempotencyRecord(
  db: Db,
  digests: IdempotencyDigests,
  documentId: string | null,
  safeReference: Readonly<Record<string, string | boolean>>,
) {
  validateIdentity(digests);
  if (!digest.test(digests.requestFingerprint)) {
    throw new Error('Invalid idempotency fingerprint');
  }
  const encoded = JSON.stringify(safeReference);
  if (Buffer.byteLength(encoded) > 1024) throw new Error('Idempotency reference too large');
  const saved = await sql`INSERT INTO idempotency_record
    (id,document_id,scope_digest,operation,key_digest,request_fingerprint,result_ref,created_at,expires_at)
    VALUES (${randomUUID()},${documentId},UNHEX(${digests.scopeDigest}),${digests.operation},
      UNHEX(${digests.keyDigest}),UNHEX(${digests.requestFingerprint}),${encoded},
      UTC_TIMESTAMP(3),UTC_TIMESTAMP(3) + INTERVAL 24 HOUR)`.execute(db);
  if (saved.numAffectedRows !== 1n) throw new Error('Idempotency result unavailable');
}
