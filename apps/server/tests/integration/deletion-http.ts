import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import type { Config } from '../../src/app/config.js';
import { createApp } from '../../src/app/createApp.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createAccountProfile } from '../../src/domains/identity/account-profile.js';
import { createIdentityComposition } from '../../src/domains/identity/identity-composition.js';
import { createDeletionRecovery } from '../../src/domains/identity/deletion-recovery.js';
import { createIdentityCleanup } from '../../src/domains/identity/deletion-cleanup.js';
import { reapplyConfirmedDeletionFence } from '../../src/domains/identity/deletion-fence.js';
import { createDeletionReconciler } from '../../src/domains/identity/deletion-reconciler.js';
import { createRecoveryBridge } from '../../src/domains/identity/recovery-bridge.js';
import {
  createRecoveryDelivery,
  type RecoveryMail,
} from '../../src/domains/identity/recovery-delivery.js';
import { createIdentityTokenGate } from '../../src/domains/identity/token-gate.js';
import {
  databasePoolOptions,
  type createDatabase,
} from '../../src/infrastructure/database/database.js';
import type {
  AccountDeletionIntent,
  IndependentRecoveryLedger,
  RecoveryRecord,
} from '../../src/infrastructure/recovery/recovery-ledger.js';
import { rehearseSyntheticRestore } from '../../src/infrastructure/recovery/synthetic-restore-replay.js';

type Db = ReturnType<typeof createDatabase>;

// Disposable MySQL plus the actual Express/identity composition. External
// mail and ledger adapters are isolated fixtures, NOT provider durability evidence.
export async function verifyDeletionHttp(db: Db, config: Config) {
  assert.equal(process.env.CI, 'true');
  assert.ok(['mudra_doc_fresh_test', 'mudra_doc_upgrade_test'].includes(config.DB_NAME));
  assert.equal(config.DB_HOST, '127.0.0.1');
  const pool = createPool(databasePoolOptions(config));
  const origin = 'https://mudra.example.invalid';
  const identity = {
    database: pool.promise(),
    origin,
    secret: randomBytes(32).toString('hex'),
  };
  const auth = createIdentity(identity);
  const password = 'Synthetic-deletion-http-123';
  const intents = new Map<string, AccountDeletionIntent>();
  const mail: RecoveryMail[] = [];
  let unavailable = false;
  const ledger: IndependentRecoveryLedger = {
    async appendOnce(record) {
      if (record.kind === 'account-deletion' && !intents.has(record.intentId))
        intents.set(record.intentId, record);
    },
    async readDurableAccountIntent(id) {
      if (unavailable) throw new Error('Synthetic ledger unavailable');
      return intents.get(id);
    },
    async readVerifiedRestoreSnapshot() {
      return [...intents.values()];
    },
  };
  // Only explicitly selected fixture accounts can reach the identity cleanup
  // completion path. This is NOT a production cross-domain readiness check.
  const completionFixtures = new Set<string>();
  const cleanFixtureIdentity = createIdentityCleanup(pool, ledger, async (scope, intent) => {
    if (!completionFixtures.has(intent.accountId)) return false;
    const [documents] = await scope.connection.execute(
      'SELECT id FROM document WHERE owner_id = ? LIMIT 1 FOR UPDATE',
      [intent.accountId],
    );
    const [reservations] = await scope.connection.execute(
      'SELECT id FROM upload_reservation WHERE owner_id = ? LIMIT 1 FOR UPDATE',
      [intent.accountId],
    );
    return (
      Array.isArray(documents) &&
      documents.length === 0 &&
      Array.isArray(reservations) &&
      reservations.length === 0
    );
  });
  const recovery = createDeletionRecovery(ledger, {
    async cleanConfirmedIntent(intent) {
      if (!completionFixtures.has(intent.accountId)) return 'pending';
      const outcome = await cleanFixtureIdentity(intent);
      return outcome === 'identity-rows-removed' ? 'complete' : 'pending';
    },
  });
  const gateKey = randomBytes(32);
  const bridge = createRecoveryBridge({
    ...identity,
    locks: pool,
    gateKey,
    deletionFenceEnabled: true,
  });
  const composition = createIdentityComposition({
    ...identity,
    locks: pool,
    gateKey,
    rateKey: randomBytes(32),
    csrfKey: randomBytes(32),
    transport: async (message) => {
      mail.push(message);
      return 'accepted';
    },
    deletionRecovery: recovery,
  });
  const server = createApp(async () => {}, composition.router).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = 'http://127.0.0.1:' + address.port;
    async function signup(googleOnly = false) {
      const email = randomUUID() + '@example.invalid';
      const result = await auth.handler(
        new Request(origin + '/api/auth/sign-up/email', {
          method: 'POST',
          headers: { origin, 'content-type': 'application/json' },
          body: JSON.stringify({ name: 'Deletion HTTP fixture', email, password }),
        }),
      );
      assert.equal(result.status, 200);
      const { user } = (await result.json()) as { user: { id: string } };
      const cookie = result.headers
        .getSetCookie()
        .map((value) => value.split(';')[0])
        .join('; ');
      assert.ok(cookie);
      if (googleOnly) {
        // Synthetic credential state only; not evidence of Google OAuth callback behavior.
        await sql`UPDATE account SET providerId = 'google', password = NULL
          WHERE userId = ${user.id} AND BINARY providerId = BINARY 'credential'`.execute(db);
      }
      const inspected = await composition.csrf.inspect(
        new Request(origin + '/api/auth/get-session', {
          headers: { cookie, 'x-mudra-csrf': 'bootstrap' },
        }),
      );
      assert.ok(inspected);
      return { id: user.id, email, cookie, proof: inspected.csrfToken };
    }
    const action = (
      account: Awaited<ReturnType<typeof signup>>,
      method: 'POST' | 'DELETE',
      body: object,
      csrf = account.proof,
    ) =>
      fetch(base + (method === 'POST' ? '/api/v1/me/deletion/confirmation' : '/api/v1/me'), {
        method,
        headers: {
          origin,
          cookie: account.cookie + '; fixture_guest=independent',
          'content-type': 'application/json',
          'x-mudra-csrf': csrf,
        },
        body: JSON.stringify(body),
      });
    const passwordInput = { method: 'password', currentPassword: password, confirmation: 'DELETE' };
    const login = (email: string, secret = password) =>
      fetch(base + '/api/auth/sign-in/email', {
        method: 'POST',
        headers: {
          origin,
          'content-type': 'application/json',
          'x-mudra-csrf': 'bootstrap',
        },
        body: JSON.stringify({ email, password: secret }),
      });
    const credential = await signup();
    const resetToken = await bridge.issue(credential.id, 'RESET_PASSWORD');
    const verificationToken = await bridge.issue(credential.id, 'VERIFY_EMAIL', credential.cookie);
    assert.ok(resetToken);
    assert.ok(verificationToken);
    const deliveryGate = createIdentityTokenGate(pool.promise(), gateKey, true);
    assert.equal(
      await deliveryGate.deliveryTarget(credential.id, 'RESET_PASSWORD', resetToken),
      credential.email,
    );
    assert.equal(
      await deliveryGate.deliveryTarget(credential.id, 'VERIFY_EMAIL', verificationToken),
      credential.email,
    );
    const signedIn = await login(credential.email);
    assert.equal(signedIn.status, 200);
    assert.ok(signedIn.headers.getSetCookie().some((cookie) => cookie.includes('session_token=')));
    assert.equal((await login(credential.email, 'Wrong-fixture')).status, 401);
    assert.equal((await login(randomUUID() + '@example.invalid')).status, 401);
    assert.equal((await action(credential, 'POST', {})).status, 403);
    assert.equal((await action(credential, 'DELETE', passwordInput, 'invalid')).status, 403);
    assert.equal(
      (await action(credential, 'DELETE', { ...passwordInput, currentPassword: 'Wrong-fixture' }))
        .status,
      403,
    );
    const pending = await action(credential, 'DELETE', passwordInput);
    assert.equal(pending.status, 202);
    assert.deepEqual(await pending.json(), { data: { status: 'pending' } });
    assert.equal(pending.headers.getSetCookie().length, 1);
    assert.match(pending.headers.getSetCookie()[0]!, /session_token=;/);
    assert.equal((await action(credential, 'DELETE', passwordInput)).status, 401);
    const fencedLogin = await login(credential.email);
    assert.equal(fencedLogin.status, 401);
    assert.equal(fencedLogin.headers.getSetCookie().length, 0);
    const sessionsAfterFence =
      await sql`SELECT id FROM session WHERE userId = ${credential.id}`.execute(db);
    assert.equal(sessionsAfterFence.rows.length, 0);
    console.info('DELETION_GUARDED_CREDENTIAL_LOGIN_PASS');
    // A preparatory fence must also deny stale session reads and profile mutations.
    const staleHeaders = {
      origin,
      cookie: credential.cookie,
      'x-mudra-csrf': 'bootstrap',
    };
    const staleSession = await fetch(base + '/api/auth/get-session', { headers: staleHeaders });
    assert.equal(staleSession.status, 200);
    assert.deepEqual(await staleSession.json(), { data: null });
    const staleProfile = await fetch(base + '/api/v1/me', { headers: staleHeaders });
    assert.equal(staleProfile.status, 401);
    const stalePatch = await fetch(base + '/api/v1/me', {
      method: 'PATCH',
      headers: {
        ...staleHeaders,
        'content-type': 'application/json',
        'x-mudra-csrf': credential.proof,
      },
      body: JSON.stringify({ name: 'Must not be saved' }),
    });
    assert.equal(stalePatch.status, 401);
    const retainedUser = await sql<{ name: string }>`SELECT name FROM \`user\`
      WHERE id = ${credential.id}`.execute(db);
    assert.deepEqual(retainedUser.rows, [{ name: 'Deletion HTTP fixture' }]);
    console.info('DELETION_STALE_SESSION_PROFILE_PASS');

    // The controlled signup route must not issue authority for a fenced mailbox.
    // Fresh registration after permanent cleanup is a separate acceptance case.
    const duplicateSignup = await fetch(base + '/api/auth/sign-up/email', {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        'x-mudra-csrf': 'bootstrap',
      },
      body: JSON.stringify({
        name: 'Duplicate fenced signup',
        email: credential.email,
        password,
      }),
    });
    assert.equal(duplicateSignup.status, 400);
    assert.equal(duplicateSignup.headers.getSetCookie().length, 0);
    const sameMailbox = await sql<{ id: string }>`SELECT id FROM \`user\`
      WHERE email = ${credential.email}`.execute(db);
    assert.deepEqual(sameMailbox.rows, [{ id: credential.id }]);
    const sessionsAfterSignup =
      await sql`SELECT id FROM session WHERE userId = ${credential.id}`.execute(db);
    assert.equal(sessionsAfterSignup.rows.length, 0);
    assert.equal(mail.length, 0);
    console.info('DELETION_FENCED_DUPLICATE_SIGNUP_PASS');

    // Simulate a reintroduced session in this disposable DB through the internal
    // unguarded fixture only. Revocation alone must not be the authority boundary.
    const reintroduced = await auth.handler(
      new Request(origin + '/api/auth/sign-in/email', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({ email: credential.email, password }),
      }),
    );
    assert.equal(reintroduced.status, 200);
    const reintroducedCookie = reintroduced.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
    assert.ok(reintroducedCookie);
    const reintroducedQuery = sql<{ id: string }>`SELECT id FROM session
      WHERE userId = ${credential.id}`;
    const reintroducedSessions = await reintroducedQuery.execute(db);
    assert.equal(reintroducedSessions.rows.length, 1);
    const reintroducedSession = reintroducedSessions.rows[0]!;
    try {
      const headers = { ...staleHeaders, cookie: reintroducedCookie };
      const denied = await fetch(base + '/api/auth/get-session', { headers });
      assert.equal(denied.status, 200);
      assert.deepEqual(await denied.json(), { data: null });
      assert.equal((await fetch(base + '/api/v1/me', { headers })).status, 401);
      const directProfile = createAccountProfile(pool.promise(), pool);
      const identity = { userId: credential.id, sessionId: reintroducedSession.id };
      assert.equal(await directProfile(identity), null);
      assert.equal(await directProfile(identity, 'Must not be saved'), null);
      console.info('DELETION_REINTRODUCED_SESSION_AUTHORITY_PASS');
    } finally {
      await sql`DELETE FROM session WHERE id = ${reintroducedSession.id}`.execute(db);
    }
    // Real library-issued proofs from before the fence cannot mutate the account.
    assert.equal(await bridge.issue(credential.id, 'RESET_PASSWORD'), null);
    assert.equal(await bridge.issue(credential.id, 'VERIFY_EMAIL', credential.cookie), null);
    assert.equal(await bridge.reset(credential.id, resetToken, password + '-new'), false);
    assert.equal(await bridge.verify(credential.id, verificationToken), false);
    console.info('DELETION_GUARDED_RECOVERY_PASS');

    // A deferred dispatch holding a real pre-fence token cannot start mail
    // delivery after the deletion fence has committed.
    let deliveries = 0;
    const deliver = createRecoveryDelivery({
      origin,
      gate: deliveryGate,
      transport: async () => {
        deliveries++;
        return 'accepted';
      },
    });
    assert.equal(await deliver(credential.id, 'RESET_PASSWORD', resetToken), 'stale');
    assert.equal(await deliver(credential.id, 'VERIFY_EMAIL', verificationToken), 'stale');
    assert.equal(deliveries, 0);
    console.info('DELETION_DEFERRED_RECOVERY_DELIVERY_PASS');

    const google = await signup(true);
    const issued = await action(google, 'POST', {});
    assert.equal(issued.status, 202);
    assert.deepEqual(await issued.json(), { data: { status: 'accepted' } });
    assert.equal(mail.length, 1);
    assert.equal(mail[0]?.to, google.email);
    const code = mail[0]?.text.match(/(?:^|\n)([0-9]{8})(?:\n|$)/)?.[1];
    assert.ok(code);
    const codeInput = { method: 'emailCode', code, confirmation: 'DELETE' };
    assert.equal((await action(google, 'DELETE', codeInput)).status, 202);
    assert.equal((await action(google, 'DELETE', codeInput)).status, 401);

    const uncertain = await signup();
    unavailable = true;
    const unknown = await action(uncertain, 'DELETE', passwordInput);
    assert.equal(unknown.status, 503);
    assert.equal(unknown.headers.getSetCookie().length, 0);
    assert.equal((await action(uncertain, 'DELETE', passwordInput)).status, 401);
    assert.equal(intents.size, 3);
    const fenced = await sql<{ user_id: string }>`SELECT user_id FROM identity_delete_fence
      WHERE user_id IN (${credential.id}, ${google.id}, ${uncertain.id})`.execute(db);
    assert.equal(fenced.rows.length, 3);
    console.info('DELETION_CONTROLLED_HTTP_REHEARSAL_PASS');

    // Recovery must find persisted fences even after the original request ends.
    // Both pre-ledger and confirmed pending intents use the same immutable ID.
    const reconcile = createDeletionReconciler(pool.promise(), recovery);
    await assert.rejects(reconcile(null, 0), /bounds/);
    await assert.rejects(reconcile('invalid'), /bounds/);
    const firstPage = await reconcile(null, 1);
    assert.equal(firstPage.scanned, 1);
    assert.equal(firstPage.unconfirmed, 1);
    assert.ok(firstPage.nextCursor);
    unavailable = false;
    const before = await sql<{
      total: number;
    }>`SELECT COUNT(*) AS total FROM identity_delete_fence`.execute(db);
    const total = Number(before.rows[0]?.total);
    let cursor: string | null = null;
    let scanned = 0;
    do {
      const page = await reconcile(cursor, 2);
      assert.equal(page.pending, page.scanned);
      assert.equal(page.unconfirmed, 0);
      assert.equal(page.complete, 0);
      assert.ok(page.scanned <= 2);
      scanned += page.scanned;
      cursor = page.nextCursor;
      assert.ok(scanned <= total);
    } while (cursor !== null);
    assert.equal(scanned, total);
    assert.equal(intents.size, total);
    assert.equal((await reconcile(null, 1)).pending, 1);
    assert.equal(intents.size, total);
    console.info('DELETION_PERSISTED_FENCE_RECONCILIATION_PASS');

    // Exercise restore orchestration using real identity persistence. Recreate
    // pre-fence rows, not a real backup import. This intentionally scoped
    // snapshot and readiness flag are fixtures, not REC-02 acceptance.
    const restoredOwner = await signup();
    assert.equal((await action(restoredOwner, 'DELETE', passwordInput)).status, 202);
    const restoreIntent = [...intents.values()].find(
      (record) => record.accountId === restoredOwner.id,
    );
    assert.ok(restoreIntent);
    await sql`DELETE FROM identity_delete_fence WHERE user_id = ${restoredOwner.id}`.execute(db);
    const restoredLogin = await auth.handler(
      new Request(origin + '/api/auth/sign-in/email', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({ email: restoredOwner.email, password }),
      }),
    );
    assert.equal(restoredLogin.status, 200);
    let snapshotAvailable = false;
    let domainReady = false;
    const restoreLedger: IndependentRecoveryLedger = {
      async appendOnce() {
        assert.fail('A confirmed restored intent does not need another append');
      },
      async readDurableAccountIntent(id) {
        return id === restoreIntent.intentId ? restoreIntent : null;
      },
      async readVerifiedRestoreSnapshot() {
        if (!snapshotAvailable) throw new Error('Synthetic snapshot unavailable');
        return [restoreIntent];
      },
    };
    const cleanIdentity = createIdentityCleanup(pool, restoreLedger, async () => domainReady);
    const restore = createDeletionRecovery(restoreLedger, {
      async cleanConfirmedIntent(intent) {
        await reapplyConfirmedDeletionFence(pool, intent);
        return (await cleanIdentity(intent)) === 'identity-rows-removed' ? 'complete' : 'pending';
      },
    });
    await assert.rejects(restore.replayAccountDeletions([]), /snapshot unavailable/);
    const beforeReplay = await sql`SELECT id FROM session
      WHERE userId = ${restoredOwner.id}`.execute(db);
    assert.equal(beforeReplay.rows.length, 1);
    snapshotAvailable = true;
    await assert.rejects(restore.replayAccountDeletions([]), /cleanup pending/);
    const afterFence = await sql`SELECT id FROM session
      WHERE userId = ${restoredOwner.id}`.execute(db);
    assert.equal(afterFence.rows.length, 0);
    const fence = await sql`SELECT intent_id FROM identity_delete_fence
      WHERE user_id = ${restoredOwner.id}`.execute(db);
    assert.deepEqual(fence.rows, [{ intent_id: restoreIntent.intentId }]);
    domainReady = true;
    // Exercise the combined verifier against the existing real MySQL identity
    // fixture. The backup, writer isolation and purge port are synthetic; this
    // is not a physical or logical backup import or document cleanup proof.
    const backup = { id: 'fixture-older-snapshot', capturedAt: restoreIntent.preparedAt };
    const cutover = restoreIntent.preparedAt;
    const boundary = 'fixture-isolated';
    const purge = {
      kind: 'document-purge' as const,
      documentId: randomUUID(),
      generation: '1',
      preparedAt: cutover,
    };
    const objects = [
      {
        key: `v1/account-deletion/${restoreIntent.intentId}.json`,
        bytes: Buffer.from(JSON.stringify(restoreIntent)),
      },
      {
        key: `v1/document-purge/${purge.documentId}/1.json`,
        bytes: Buffer.from(JSON.stringify(purge)),
      },
    ];
    const input = {
      backup,
      cutover,
      coverage: {
        backup: { ...backup },
        cutover,
        boundary,
        intervals: [{ from: backup.capturedAt, through: cutover }],
        expected: objects.map(({ key, bytes }) => ({
          key,
          sha256: createHash('sha256').update(bytes).digest('hex'),
        })),
      },
      pages: [{ boundary, cursor: null, nextCursor: null, objects }],
      survivingFences: [restoreIntent],
    };
    let purgeReady = false;
    let readinessChecks = 0;
    const ports = {
      async readWriterBoundary() {
        return boundary;
      },
      async replayAccounts(
        records: readonly RecoveryRecord[],
        fences: readonly AccountDeletionIntent[],
      ) {
        assert.deepEqual(records, [restoreIntent, purge]);
        await restore.replayAccountDeletions(fences);
      },
      async replayDocumentPurge(record: Extract<RecoveryRecord, { kind: 'document-purge' }>) {
        assert.deepEqual(record, purge);
        return purgeReady ? ('complete' as const) : ('pending' as const);
      },
      async verifyReadiness() {
        readinessChecks++;
        const rows = await sql`SELECT id FROM \`user\` WHERE id = ${restoredOwner.id}`.execute(db);
        return rows.rows.length === 0 ? ('verified' as const) : ('pending' as const);
      },
    };
    await assert.rejects(rehearseSyntheticRestore(input, ports), /blocked/);
    assert.equal(readinessChecks, 0);
    purgeReady = true;
    assert.equal(await rehearseSyntheticRestore(input, ports), 'synthetic-replay-complete');
    assert.equal(readinessChecks, 1);
    console.info('REC_C03_MYSQL_IDENTITY_SYNTHETIC_PURGE_REPLAY_PASS');
    const removed = await sql`SELECT id FROM \`user\` WHERE id = ${restoredOwner.id}`.execute(db);
    assert.equal(removed.rows.length, 0);
    const replacement = await auth.handler(
      new Request(origin + '/api/auth/sign-up/email', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Restore replacement fixture',
          email: restoredOwner.email,
          password,
        }),
      }),
    );
    assert.equal(replacement.status, 200);
    const fresh: { user: { id: string } } = await replacement.json();
    assert.notEqual(fresh.user.id, restoredOwner.id);
    await restore.replayAccountDeletions([]);
    const surviving = await sql`SELECT id FROM \`user\` WHERE id = ${fresh.user.id}`.execute(db);
    assert.equal(surviving.rows.length, 1);
    const freshSessions = await sql`SELECT id FROM session
      WHERE userId = ${fresh.user.id}`.execute(db);
    assert.equal(freshSessions.rows.length, 1);
    console.info('DELETION_RESTORE_IDENTITY_REPLAY_PASS');

    // Full HTTP completion for an identity-only fixture with no document or
    // reservation references. Do not mistake the synthetic ledger for REC-02.
    const completeOwner = await signup();
    completionFixtures.add(completeOwner.id);
    const completeResponse = await action(completeOwner, 'DELETE', passwordInput);
    assert.equal(completeResponse.status, 204);
    assert.equal(await completeResponse.text(), '');
    const cleared = completeResponse.headers.getSetCookie();
    assert.equal(cleared.length, 1);
    assert.match(cleared[0]!, /session_token=;/);
    assert.doesNotMatch(cleared[0]!, /fixture_guest/);
    const completedUser = await sql`SELECT id FROM \`user\` WHERE id = ${completeOwner.id}`.execute(
      db,
    );
    assert.equal(completedUser.rows.length, 0);
    assert.ok([...intents.values()].some((record) => record.accountId === completeOwner.id));
    assert.equal((await login(completeOwner.email)).status, 401);
    assert.equal((await action(completeOwner, 'DELETE', passwordInput)).status, 401);

    // A retained reference prevents HTTP 204, even with a confirmed intent.
    // No production document cleanup is simulated here.
    const blockedOwner = await signup();
    completionFixtures.add(blockedOwner.id);
    const blockedDraft = randomUUID();
    await sql`INSERT INTO document
      (id,owner_id,status,revision,resume_step,purge_generation,finalization_generation,last_meaningful_at,created_at,updated_at)
      VALUES (${blockedDraft},${blockedOwner.id},'DRAFT',0,1,0,0,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(
      db,
    );
    const blockedResponse = await action(blockedOwner, 'DELETE', passwordInput);
    assert.equal(blockedResponse.status, 202);
    assert.deepEqual(await blockedResponse.json(), { data: { status: 'pending' } });
    const blockedIntent = [...intents.values()].find(
      (record) => record.accountId === blockedOwner.id,
    );
    assert.ok(blockedIntent);
    assert.equal(await recovery.settleFence(blockedIntent), 'pending');
    const blockedRows = await sql`SELECT id FROM document WHERE id = ${blockedDraft}`.execute(db);
    assert.equal(blockedRows.rows.length, 1);
    const blockedFence = await sql`SELECT user_id FROM identity_delete_fence
      WHERE user_id = ${blockedOwner.id}`.execute(db);
    assert.equal(blockedFence.rows.length, 1);
    assert.equal((await login(blockedOwner.email)).status, 401);
    // Test-only removal of the synthetic reference models completion of the
    // external domain step; this is not a document deletion implementation.
    await sql`DELETE FROM document WHERE id = ${blockedDraft}`.execute(db);
    assert.equal(await recovery.settleFence(blockedIntent), 'complete');
    const removedBlocked = await sql`SELECT id FROM \`user\` WHERE id = ${blockedOwner.id}`.execute(
      db,
    );
    assert.equal(removedBlocked.rows.length, 0);
    console.info('DELETION_HTTP_COMPLETION_BOUNDARY_PASS');
  } finally {
    await composition.stopAndDrain(10000);
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    await pool.promise().end();
  }
}
