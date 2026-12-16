import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadConfig } from '../../src/app/config.js';
import { createDatabase } from '../../src/infrastructure/database/database.js';

assert.equal(process.env.CI, 'true');
const config = loadConfig();
assert.equal(config.DB_HOST, '127.0.0.1');
assert.equal(config.DB_NAME, 'mudra_combined_fresh_test');
assert.equal(config.DB_USER, 'mudra_test');
assert.equal(config.DB_PASSWORD, 'synthetic-test-only');
const db = createDatabase(config);
const owner = randomUUID();
const document = randomUUID();
const key = randomBytes(32);
const scope = randomBytes(32);
const fingerprint = randomBytes(32);
const result = { fileId: randomUUID(), revision: '18446744073709551615', duplicateWarning: false };

try {
  await db.transaction().execute(async (tx) => {
    await sql`INSERT INTO \`user\` (id,name,email,emailVerified)
      VALUES (${owner},'Synthetic',${owner + '@example.invalid'},1)`.execute(tx);
    await sql`INSERT INTO document (id,owner_id,status,revision,resume_step,purge_generation,
      finalization_generation,last_meaningful_at,created_at,updated_at)
      VALUES (${document},${owner},'DRAFT',0,1,0,0,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(
      tx,
    );

    function insert(documentId: string | null, operation: string, reference: unknown) {
      return sql`INSERT INTO idempotency_record (id,document_id,scope_digest,operation,key_digest,
        request_fingerprint,result_ref,created_at,expires_at)
        VALUES (${randomUUID()},${documentId},${scope},${operation},${key},${fingerprint},
        ${reference === null ? null : JSON.stringify(reference)},UTC_TIMESTAMP(3),UTC_TIMESTAMP(3) + INTERVAL 1 DAY)`.execute(
        tx,
      );
    }
    const upload = 'upload-first';
    const invalid = { code: 'ER_CHECK_CONSTRAINT_VIOLATED' };
    await assert.rejects(insert(null, upload, result), invalid);
    await assert.rejects(insert(document, upload, null), invalid);
    await assert.rejects(
      insert(document, upload, { ...result, revision: '18446744073709551616' }),
      invalid,
    );
    await assert.rejects(
      insert(document, upload, { ...result, filename: 'synthetic.pdf' }),
      invalid,
    );
    await assert.rejects(insert(randomUUID(), upload, result), { code: 'ER_NO_REFERENCED_ROW_2' });
    await insert(document, upload, result);
    await assert.rejects(insert(document, upload, result), { code: 'ER_DUP_ENTRY' });
    await insert(document, 'upload-additional', result);
    await assert.rejects(sql`DELETE FROM document WHERE id = ${document}`.execute(tx), {
      code: 'ER_ROW_IS_REFERENCED_2',
    });
    // The cleanup owner removes scoped replay references before deleting the document.
    await sql`DELETE FROM idempotency_record WHERE document_id = ${document}`.execute(tx);
    await sql`DELETE FROM document WHERE id = ${document}`.execute(tx);
    await sql`DELETE FROM \`user\` WHERE id = ${owner}`.execute(tx);
  });
  console.info('UPLOAD_IDEMPOTENCY_MIGRATION_CONSTRAINTS_PASS');
} finally {
  await db.destroy();
}
