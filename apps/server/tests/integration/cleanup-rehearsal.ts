import assert from 'node:assert/strict';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import {
  createSettlementWorker,
  type SettlementStore,
} from '../../src/infrastructure/cleanup/object-settlement.js';
import { sql } from 'kysely';
import type { Pool } from 'mysql2';
import { newObjectIdentity, objectIdentity } from '../../src/domains/documents/private-object.js';
import {
  withAccountTransaction,
  type AccountAuthorityScope,
} from '../../src/domains/identity/account-authority.js';
import { requireFencedDocumentCleanup } from '../../src/infrastructure/database/document-cleanup-inspection.js';
import type { AccountDeletionIntent } from '../../src/infrastructure/recovery/recovery-ledger.js';

// Test-only sidecar. No bearer tokens, provider credentials, or new migrations.
export type CleanupFixture = {
  grant: { id: string; recipientId: string; documentId: string; expires: number; revoked: boolean };
  session: { grantId: string; recipientId: string; documentId: string };
  jobId: string;
  attempt: { attemptId: string; objectId: string; intent: AccountDeletionIntent };
  unrelatedOwner: string;
};

export async function seedCleanupFixture(
  scope: AccountAuthorityScope,
  fence: AccountDeletionIntent,
  sent: string,
  file: string,
  unrelatedOwner: string,
): Promise<CleanupFixture> {
  await requireFencedDocumentCleanup(scope, fence);
  const { db } = scope;
  const documentId = randomUUID();
  const fileId = randomUUID();
  const orphan = newObjectIdentity('ORIGINAL');
  // Preserve the original retained-owner regression. Detach only a second synthetic sent copy.
  await sql`INSERT INTO document
    (id,owner_id,status,revision,resume_step,purge_generation,finalization_generation,
     last_meaningful_at,created_at,updated_at,activated_at)
    SELECT ${documentId},owner_id,status,revision,resume_step,purge_generation,finalization_generation,
      last_meaningful_at,created_at,updated_at,activated_at FROM document
    WHERE id=${sent} AND owner_id=${fence.accountId} AND status='AWAITING' AND activated_at IS NOT NULL`.execute(
    db,
  );
  await sql`INSERT INTO document_file (id,document_id,object_id,filename,position,page_count,created_at)
    SELECT ${fileId},${documentId},object_id,filename,position,page_count,created_at
    FROM document_file WHERE id=${file} AND document_id=${sent}`.execute(db);
  await sql`INSERT INTO document_page
    (id,document_id,file_id,source_page_index,media_x,media_y,media_width,media_height,
     crop_x,crop_y,crop_width,crop_height,rotation,user_unit)
    SELECT ${randomUUID()},${documentId},${fileId},source_page_index,media_x,media_y,media_width,
      media_height,crop_x,crop_y,crop_width,crop_height,rotation,user_unit
    FROM document_page WHERE file_id=${file} AND document_id=${sent} AND source_page_index=0`.execute(
    db,
  );
  const grant = {
    id: randomUUID(),
    recipientId: randomUUID(),
    documentId,
    expires: 100,
    revoked: false,
  };
  const session = { grantId: grant.id, recipientId: grant.recipientId, documentId };
  await sql`UPDATE document SET owner_id=NULL WHERE id=${documentId} AND owner_id=${fence.accountId}
    AND activated_at IS NOT NULL AND status='AWAITING'`.execute(db);
  // Abandoned synthetic original. The worker must commit the marker before provider I/O.
  await sql`INSERT INTO storage_object (id,object_key,kind,state,created_at,delete_after)
    VALUES (${orphan.id},${orphan.key},'ORIGINAL','STAGED',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(
    db,
  );
  return {
    grant,
    session,
    jobId: randomUUID(),
    attempt: { attemptId: randomUUID(), objectId: orphan.id, intent: structuredClone(fence) },
    unrelatedOwner,
  };
}

export async function rehearseCleanup(
  pool: Pool,
  fence: AccountDeletionIntent,
  fixture: CleanupFixture,
  sharedId: string,
  unrelated: string,
  pendingId: string,
) {
  const { grant, attempt, unrelatedOwner } = fixture;
  const orphanId = attempt.objectId;
  const locked = <T>(work: (scope: AccountAuthorityScope) => Promise<T>) =>
    withAccountTransaction(pool, { userId: fence.accountId }, async (scope) => {
      await requireFencedDocumentCleanup(scope, fence);
      return work(scope);
    });
  await locked(async ({ db }) => {
    // Model grant binding only. The 20-key schema has no recipient/grant verifier.
    const { session } = fixture;
    const resolve = async (target: string, current = grant, now = 99) => {
      if (
        current.revoked ||
        current.expires <= now ||
        current.id !== session.grantId ||
        current.recipientId !== session.recipientId ||
        current.documentId !== session.documentId ||
        target !== session.documentId
      )
        return null;
      const result = await sql<{ object_id: string }>`SELECT f.object_id FROM document d
        JOIN document_file f ON f.document_id=d.id
        JOIN document_page p ON p.document_id=d.id AND p.file_id=f.id
        JOIN storage_object o ON o.id=f.object_id AND o.state='VERIFIED'
        WHERE d.id=${target} AND d.status='AWAITING' AND d.activated_at IS NOT NULL
          AND d.owner_id IS NULL AND p.source_page_index=0`.execute(db);
      return result.rows.length === 1 ? result.rows[0]?.object_id : null;
    };
    assert.equal(await resolve(grant.documentId), sharedId);
    assert.equal(await resolve(unrelated), null);
    assert.equal(await resolve(grant.documentId, grant, grant.expires), null);
    assert.equal(await resolve(grant.documentId, { ...grant, revoked: true }), null);
    assert.equal(await resolve(grant.documentId, { ...grant, recipientId: randomUUID() }), null);
    assert.equal(await resolve(grant.documentId, { ...grant, id: randomUUID() }), null);
    const foreign = await sql`SELECT f.id FROM document d JOIN document_file f ON f.document_id=d.id
      WHERE d.id=${unrelated} AND d.owner_id=${unrelatedOwner} AND f.object_id=${sharedId}`.execute(
      db,
    );
    assert.equal(foreign.rows.length, 1);
  });

  // Only the mounted reference types can be exercised here. No real provider calls.
  const inventory = async ({ db }: AccountAuthorityScope, id: string) => {
    const expected = objectIdentity('ORIGINAL', id);
    const row = await sql<{
      object_key: string;
      state: string;
      due: number;
    }>`SELECT object_key,state,
      delete_after<=UTC_TIMESTAMP(3) AS due FROM storage_object
      WHERE id=${id} AND kind='ORIGINAL' FOR UPDATE`.execute(db);
    const object = row.rows[0];
    if (!object || object.object_key !== expected.key) return 'missing';
    const holds =
      await sql`SELECT id FROM upload_reservation WHERE object_id=${id} LIMIT 1 FOR UPDATE`.execute(
        db,
      );
    const files =
      await sql`SELECT id FROM document_file WHERE object_id=${id} LIMIT 1 FOR UPDATE`.execute(db);
    if (holds.rows.length) return 'reserved';
    if (files.rows.length) return 'referenced';
    if (id !== orphanId || object.due !== 1) return 'unknown';
    return object.state;
  };
  const restored = process.env.DB_NAME === 'mudra_combined_fresh_restore_test';
  await locked(async (scope) => {
    assert.equal(await inventory(scope, sharedId), 'referenced');
    assert.equal(await inventory(scope, pendingId), 'reserved');
    assert.equal(await inventory(scope, orphanId), restored ? 'DELETING' : 'STAGED');
  });
  // Synthetic sidecar emulates the independent binding. Only the two mounted
  // reference types exist in this fixture. Restored SQL rows remain read-only.
  const path = process.env.BFR_UPLOAD_RESTORE_FIXTURE;
  assert.ok(path);
  const providerPath = path + '.provider';
  const firstClaim = { jobId: fixture.jobId, owner: 'initial', fence: '1' };
  const current = restored ? { jobId: fixture.jobId, owner: 'restarted', fence: '2' } : firstClaim;
  const receipts = new Set<string>();
  const store: SettlementStore = {
    locked(candidate, _claim, work) {
      return locked(async (scope) => {
        const state = await inventory(scope, candidate.objectId);
        if (state !== 'STAGED' && state !== 'DELETING') throw Error('Unavailable cleanup target');
        return work(
          {
            binding: attempt,
            claim: current,
            leaseActive: true,
            key: objectIdentity('ORIGINAL', orphanId).key,
            kind: 'ORIGINAL',
            state,
            files: 0,
            reservations: 0,
            marks: 0,
            attempts: 0,
            finals: 0,
            due: true,
            writesClosed: true,
            inventoryComplete: true,
          },
          {
            async markDeleting() {
              assert.equal(restored, false);
              await sql`UPDATE storage_object SET state='DELETING' WHERE id=${orphanId} AND state='STAGED'`.execute(
                scope.db,
              );
              return (await inventory(scope, orphanId)) === 'DELETING';
            },
            async recordAbsence() {
              receipts.add(candidate.attemptId);
              return true;
            },
          },
        );
      });
    },
  };
  const objects = new Set([sharedId, orphanId, pendingId]);
  let settled = false;
  let versions: number | null = null;
  let attempts = 0;
  let acknowledgements = 0;
  const retry = async (
    id: string,
    interrupt: 'before' | 'lost-ack' | 'after' | 'none' = 'none',
    claim = current,
  ) => {
    const signal = new AbortController();
    const settle = createSettlementWorker(
      {
        async readDurableAccountIntent() {
          return structuredClone(fence);
        },
      },
      store,
      {
        async writes() {
          return settled && versions !== null ? 'settled' : 'unknown';
        },
        async remove(object) {
          if (interrupt === 'before') throw Error('No request');
          attempts++;
          objects.delete(object.id);
          if (interrupt === 'lost-ack') {
            await writeFile(
              providerPath,
              JSON.stringify({ attempt, firstClaim, remaining: [...objects] }),
              { flag: 'wx', mode: 0o600, flush: true },
            );
            return 'unknown';
          }
          acknowledgements++;
          if (interrupt === 'after') signal.abort();
          return 'acknowledged';
        },
        async verify(object) {
          return versions === 0 && !objects.has(object.id) ? 'absent-all-versions' : 'unknown';
        },
      },
    );
    return settle({ ...attempt, objectId: id }, claim, signal.signal);
  };
  if (!restored) {
    assert.equal(await retry(orphanId), 'pending');
    assert.equal(await locked((scope) => inventory(scope, orphanId)), 'DELETING');
    settled = true;
    assert.equal(await retry(orphanId), 'pending');
    versions = 0;
    for (const id of [randomUUID(), sharedId, pendingId]) assert.equal(await retry(id), 'pending');
    assert.equal(await retry(orphanId, 'before'), 'pending');
    assert.equal(attempts, 0);
    assert.equal(await retry(orphanId, 'lost-ack'), 'pending');
    assert.equal(objects.has(orphanId), false);
    assert.equal(acknowledgements, 0);
    assert.equal(receipts.size, 0);
    // A separate process loads the private fixture and the imported database.
    assert.deepEqual(JSON.parse(await readFile(providerPath, 'utf8')), {
      attempt,
      firstClaim,
      remaining: [sharedId, pendingId],
    });
    console.info('BFR02_INTERRUPTED_SETTLEMENT_CHECKPOINT_PASS');
    return;
  }
  const persisted = JSON.parse(await readFile(providerPath, 'utf8')) as {
    attempt: CleanupFixture['attempt'];
    firstClaim: typeof firstClaim;
    remaining: string[];
  };
  assert.deepEqual(persisted, { attempt, firstClaim, remaining: [sharedId, pendingId] });
  await unlink(providerPath);
  objects.clear();
  for (const id of persisted.remaining) objects.add(id);
  settled = true;
  versions = 0;
  assert.equal(await retry(orphanId, 'none', persisted.firstClaim), 'pending');
  assert.equal(attempts, 0);
  assert.equal(receipts.size, 0);
  console.info('BFR02_RESTORED_STALE_LEASE_DENIAL_PASS');
  // A late write invalidates prior absence. Recheck the durable marker on retry.
  settled = false;
  objects.add(orphanId);
  assert.equal(await retry(orphanId), 'pending');
  assert.equal(attempts, 0);
  settled = true;
  assert.equal(await retry(orphanId, 'after'), 'pending');
  assert.equal(acknowledgements, 1);
  versions = 1;
  assert.equal(await retry(orphanId), 'pending');
  assert.equal(receipts.size, 0);
  versions = 0;
  assert.equal(await retry(orphanId), 'absence-recorded');
  assert.equal(await retry(orphanId), 'absence-recorded');
  assert.deepEqual(objects, new Set([sharedId, pendingId]));
  assert.deepEqual([...receipts], [attempt.attemptId]);
  console.info('BFR02_SETTLEMENT_WORKER_RETRY_PASS');
}
