import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { createPool } from 'mysql2';
import type { Config } from '../../src/app/config.js';
import { withAccountAuthority } from '../../src/domains/identity/account-authority.js';
import {
  prepareDeletionFence,
  reapplyConfirmedDeletionFence,
} from '../../src/domains/identity/deletion-fence.js';
import { createDeletionChallengeStore } from '../../src/domains/identity/deletion-challenge-store.js';
import {
  createDeletionPasswordProof,
  readDeletionEligibility,
} from '../../src/domains/identity/deletion-eligibility.js';
import { createIdentity } from '../../src/domains/identity/identity.js';
import { createIdentityCleanup } from '../../src/domains/identity/deletion-cleanup.js';
import { createConfigurationOperator } from '../../src/domains/identity/configuration-operator.js';
import { createRecoveryBridge } from '../../src/domains/identity/recovery-bridge.js';
import {
  databasePoolOptions,
  type createDatabase,
} from '../../src/infrastructure/database/database.js';

type Db = ReturnType<typeof createDatabase>;

async function insertSession(db: Db, userId: string, sessionId: string) {
  await sql`INSERT INTO session (id,userId,expiresAt,updatedAt,token)
    VALUES (${sessionId},${userId},CURRENT_TIMESTAMP(3) + INTERVAL 1 DAY,CURRENT_TIMESTAMP(3),${randomUUID()})`.execute(
    db,
  );
}

export async function verifyDeletionFence(db: Db, config: Config) {
  const pool = createPool(databasePoolOptions(config));
  const origin = 'https://mudra.example.invalid';
  const password = 'Synthetic-only-fence-test-123';
  const identityConfig = {
    database: pool.promise(),
    origin,
    secret: randomBytes(32).toString('hex'),
  };
  const auth = createIdentity(identityConfig);

  function request(path: string, body: object) {
    return new Request(origin + '/api/auth/' + path, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  try {
    for (const firstOperation of ['fence', 'session', 'draft'] as const) {
      const email = randomUUID() + '@example.invalid';
      const signup = await auth.handler(
        request('sign-up/email', { name: 'Fence fixture', email, password }),
      );
      assert.equal(signup.status, 200);
      const created: { user: { id: string } } = await signup.json();
      const userId = created.user.id;
      const initial = await sql<{
        id: string;
      }>`SELECT id FROM session WHERE userId = ${userId}`.execute(db);
      assert.equal(initial.rows.length, 1);
      const sessionId = initial.rows[0]!.id;
      const draft = randomUUID();
      const session = { userId, sessionId };
      await sql`INSERT INTO document
        (id,owner_id,status,revision,resume_step,purge_generation,finalization_generation,last_meaningful_at,created_at,updated_at)
        VALUES (${draft},${userId},'DRAFT',0,1,0,0,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(
        db,
      );

      // Paused work holds the real MySQL account authority lock on its pinned connection.
      const entered = Promise.withResolvers<void>();
      const release = Promise.withResolvers<void>();
      async function hold() {
        entered.resolve();
        await release.promise;
      }
      const prepare = () =>
        prepareDeletionFence(pool, session, async () => {
          if (firstOperation === 'fence') await hold();
          return true;
        });
      const issue = () =>
        withAccountAuthority(pool, { userId }, async (scope) => {
          if (firstOperation === 'session') await hold();
          const guardedAuth = createIdentity(identityConfig, scope);
          const response = await guardedAuth.handler(request('sign-in/email', { email, password }));
          assert.equal(response.status, 200);
          const login: { user: { id: string } } = await response.json();
          assert.equal(login.user.id, userId);
          assert.ok(
            response.headers.getSetCookie().some((cookie) => cookie.includes('session_token=')),
          );
        });
      const mutate = (pause = false) =>
        withAccountAuthority(pool, { userId, session }, async ({ db: pinned }) => {
          if (pause) await hold();
          await sql`UPDATE document SET revision = revision + 1 WHERE id = ${draft} AND owner_id = ${userId}`.execute(
            pinned,
          );
        });

      assert.equal(await prepareDeletionFence(pool, session, async () => false), null);
      function expectAuthorityLock(first: Promise<unknown>) {
        return Promise.race([
          entered.promise,
          first.then(() => assert.fail('Expected authority lock')),
        ]);
      }
      let restoreIntent;
      if (firstOperation === 'fence') {
        const deletion = prepare();
        await expectAuthorityLock(deletion);
        const sessionCreation = issue();
        const draftMutation = mutate();
        release.resolve();
        const [intent, issued, mutated] = await Promise.all([
          deletion,
          sessionCreation,
          draftMutation,
        ]);
        assert.equal(intent?.kind, 'account-deletion');
        restoreIntent = intent;
        assert.deepEqual(issued, { kind: 'denied' });
        assert.deepEqual(mutated, { kind: 'denied' });
      } else {
        const operation = firstOperation === 'session' ? issue() : mutate(true);
        await expectAuthorityLock(operation);
        const deletion = prepare();
        release.resolve();
        const [completed, intent] = await Promise.all([operation, deletion]);
        assert.deepEqual(completed, { kind: 'authorized', value: undefined });
        assert.equal(intent?.kind, 'account-deletion');
      }

      const sessions = await sql`SELECT id FROM session WHERE userId = ${userId}`.execute(db);
      assert.equal(sessions.rows.length, 0);
      const fences =
        await sql`SELECT intent_id FROM identity_delete_fence WHERE user_id = ${userId}`.execute(
          db,
        );
      assert.equal(fences.rows.length, 1);
      assert.deepEqual(await mutate(), { kind: 'denied' });
      assert.equal(await prepareDeletionFence(pool, session, async () => true), null);
      const revisions = await sql<{
        revision: number;
      }>`SELECT revision FROM document WHERE id = ${draft}`.execute(db);
      assert.equal(Number(revisions.rows[0]?.revision), firstOperation === 'draft' ? 1 : 0);

      if (restoreIntent) {
        // Recreate the pre-fence rows in this disposable DB to simulate an older snapshot.
        await sql`DELETE FROM identity_delete_fence WHERE user_id = ${userId}`.execute(db);
        await insertSession(db, userId, sessionId);
        await reapplyConfirmedDeletionFence(pool, restoreIntent);
        await reapplyConfirmedDeletionFence(pool, restoreIntent);
        await assert.rejects(
          reapplyConfirmedDeletionFence(pool, { ...restoreIntent, intentId: randomUUID() }),
          /Conflicting/,
        );
        const restored = await sql<{
          intent_id: string;
        }>`SELECT intent_id FROM identity_delete_fence WHERE user_id = ${userId}`.execute(db);
        assert.deepEqual(restored.rows, [{ intent_id: restoreIntent.intentId }]);
        const restoredSessions = await sql`SELECT id FROM session WHERE userId = ${userId}`.execute(
          db,
        );
        assert.equal(restoredSessions.rows.length, 0);
        assert.deepEqual(await mutate(), { kind: 'denied' });
        console.info('DELETION_FENCE_RESTORE_REHEARSAL_PASS');
      }
    }
    // Exercise persistence and consumption with the actual challenge/fence schema.
    const email = randomUUID() + '@example.invalid';
    const signup = await auth.handler(
      request('sign-up/email', { name: 'Challenge fixture', email, password }),
    );
    assert.equal(signup.status, 200);
    const created: { user: { id: string } } = await signup.json();
    const userId = created.user.id;
    const sessions = await sql<{
      id: string;
    }>`SELECT id FROM session WHERE userId = ${userId}`.execute(db);
    const session = { userId, sessionId: sessions.rows[0]!.id };
    const store = createDeletionChallengeStore(randomBytes(32));
    const guarded = <T>(work: Parameters<typeof withAccountAuthority<T>>[2]) =>
      withAccountAuthority(pool, { userId, session }, work);
    const issue = async () => {
      const result = await guarded((scope) => store.issue(scope, session));
      if (result.kind !== 'authorized') throw new Error('Fixture account denied');
      return result.value;
    };
    const first = await issue();
    const second = await issue();
    assert.notEqual(first.challengeId, second.challengeId);
    await guarded((scope) => store.invalidate(scope, userId, first.challengeId));
    const current = await sql<{
      challenge_id: string;
      code_digest: Buffer;
    }>`SELECT challenge_id, code_digest FROM identity_delete_challenge WHERE user_id = ${userId}`.execute(
      db,
    );
    assert.equal(current.rows[0]?.challenge_id, second.challengeId);
    assert.equal(current.rows[0]?.code_digest.length, 32);
    const wrong = (second.code[0] === '0' ? '1' : '0') + second.code.slice(1);
    for (let i = 0; i < 5; i++) {
      assert.equal(
        await prepareDeletionFence(pool, session, (scope) =>
          store.verifyAndConsume(scope, session, wrong),
        ),
        null,
      );
    }
    assert.equal(
      await prepareDeletionFence(pool, session, (scope) =>
        store.verifyAndConsume(scope, session, second.code),
      ),
      null,
    );
    const failed = await sql<{
      failed_attempts: number;
    }>`SELECT failed_attempts FROM identity_delete_challenge WHERE user_id = ${userId}`.execute(db);
    assert.equal(Number(failed.rows[0]?.failed_attempts), 5);

    const third = await issue();
    const otherSession = { userId, sessionId: randomUUID() };
    await insertSession(db, userId, otherSession.sessionId);
    assert.equal(
      await prepareDeletionFence(pool, otherSession, (scope) =>
        store.verifyAndConsume(scope, otherSession, third.code),
      ),
      null,
    );
    // Force a rollback after consuming valid proof and verify the same proof
    // remains usable with no fence or revoked session.
    await assert.rejects(
      guarded(async (scope) => {
        assert.equal(await store.verifyAndConsume(scope, session, third.code), true);
        throw new Error('Fixture rollback');
      }),
      /Fixture rollback/,
    );
    const intent = await prepareDeletionFence(pool, session, (scope) =>
      store.verifyAndConsume(scope, session, third.code),
    );
    assert.equal(intent?.kind, 'account-deletion');
    const remaining =
      await sql`SELECT user_id FROM identity_delete_challenge WHERE user_id = ${userId}`.execute(
        db,
      );
    assert.equal(remaining.rows.length, 0);
    assert.equal(
      await prepareDeletionFence(pool, session, (scope) =>
        store.verifyAndConsume(scope, session, third.code),
      ),
      null,
    );
    console.info('DELETION_CHALLENGE_PERSISTENCE_REHEARSAL_PASS');
    const proofEmail = randomUUID() + '@example.invalid';
    const proofSignup = await auth.handler(
      request('sign-up/email', { name: 'Password proof fixture', email: proofEmail, password }),
    );
    assert.equal(proofSignup.status, 200);
    const proofUser: { user: { id: string } } = await proofSignup.json();
    const proofUserId = proofUser.user.id;
    const proofSessions = await sql<{
      id: string;
    }>`SELECT id FROM session WHERE userId = ${proofUserId}`.execute(db);
    const proofSession = { userId: proofUserId, sessionId: proofSessions.rows[0]!.id };
    const cookie = proofSignup.headers
      .getSetCookie()
      .find((value) => value.includes('session_token='))
      ?.split(';')[0];
    assert.ok(cookie);
    const eligibility = await withAccountAuthority(
      pool,
      { userId: proofUserId, session: proofSession },
      (scope) => readDeletionEligibility(scope, proofSession),
    );
    assert.deepEqual(eligibility, {
      kind: 'authorized',
      value: { method: 'password', email: proofEmail },
    });
    const provePassword = createDeletionPasswordProof(identityConfig);
    assert.equal(
      await prepareDeletionFence(pool, proofSession, (scope) =>
        provePassword(scope, proofSession, cookie, 'Wrong-password-fixture'),
      ),
      null,
    );
    assert.equal(
      await prepareDeletionFence(pool, proofSession, (scope) =>
        provePassword(scope, proofSession, '', password),
      ),
      null,
    );
    assert.equal(
      (
        await prepareDeletionFence(pool, proofSession, (scope) =>
          provePassword(scope, proofSession, cookie, password),
        )
      )?.kind,
      'account-deletion',
    );
    console.info('DELETION_PASSWORD_PROOF_REHEARSAL_PASS');

    // Unmounted identity-row slice. The fixture readiness flag is not evidence
    // of real cross-domain cleanup or independently durable storage.
    const cleanupEmail = randomUUID() + '@example.invalid';
    const cleanupSignup = await auth.handler(
      request('sign-up/email', { name: 'Cleanup fixture', email: cleanupEmail, password }),
    );
    assert.equal(cleanupSignup.status, 200);
    const cleanupUser: { user: { id: string } } = await cleanupSignup.json();
    const cleanupId = cleanupUser.user.id;
    const cleanupCookie = cleanupSignup.headers
      .getSetCookie()
      .find((value) => value.includes('session_token='))
      ?.split(';')[0];
    assert.ok(cleanupCookie);
    const cleanupSessions = await sql<{
      id: string;
    }>`SELECT id FROM session WHERE userId = ${cleanupId}`.execute(db);
    const cleanupSession = { userId: cleanupId, sessionId: cleanupSessions.rows[0]!.id };
    const bridge = createRecoveryBridge({
      ...identityConfig,
      locks: pool,
      gateKey: randomBytes(32),
      deletionFenceEnabled: true,
    });
    const reset = await bridge.issue(cleanupId, 'RESET_PASSWORD');
    const verify = await bridge.issue(cleanupId, 'VERIFY_EMAIL', cleanupCookie);
    assert.ok(reset);
    assert.ok(verify);
    // A verified operator can act before fencing. No actual config write is
    // required to prove that the protected transaction callback is reached.
    await sql`UPDATE \`user\` SET emailVerified = 1 WHERE id = ${cleanupId}`.execute(db);
    const operator = createConfigurationOperator(pool, identityConfig, cleanupId, true);
    let operatorCalls = 0;
    const operatorWork = async () => ++operatorCalls;
    assert.deepEqual(await operator(cleanupSession, cleanupCookie, password, operatorWork), {
      kind: 'authorized',
      value: 1,
    });
    const cleanupChallenge = await withAccountAuthority(
      pool,
      { userId: cleanupId, session: cleanupSession },
      (scope) => store.issue(scope, cleanupSession),
    );
    assert.equal(cleanupChallenge.kind, 'authorized');
    const cleanupIntent = await prepareDeletionFence(pool, cleanupSession, async () => true);
    assert.ok(cleanupIntent);
    // Bypass HTTP admission only in the disposable fixture to recreate a
    // library session. The transaction guard must deny even a valid password.
    const oldOperatorLogin = await auth.handler(
      request('sign-in/email', { email: cleanupEmail, password }),
    );
    assert.equal(oldOperatorLogin.status, 200);
    const oldOperatorCookie = oldOperatorLogin.headers
      .getSetCookie()
      .find((value) => value.includes('session_token='))
      ?.split(';')[0];
    assert.ok(oldOperatorCookie);
    const oldOperatorSessions = await sql<{
      id: string;
    }>`SELECT id FROM session WHERE userId = ${cleanupId}`.execute(db);
    assert.equal(oldOperatorSessions.rows.length, 1);
    const staleOperator = { userId: cleanupId, sessionId: oldOperatorSessions.rows[0]!.id };
    assert.deepEqual(await operator(staleOperator, oldOperatorCookie, password, operatorWork), {
      kind: 'unauthenticated',
    });
    assert.equal(operatorCalls, 1);
    let durable: unknown;
    let domainReady = false;
    const cleanup = createIdentityCleanup(
      pool,
      {
        async readDurableAccountIntent() {
          return durable;
        },
      },
      async () => domainReady,
    );
    assert.equal(await cleanup(cleanupIntent), 'pending');
    durable = { ...cleanupIntent, accountId: randomUUID() };
    assert.equal(await cleanup(cleanupIntent), 'pending');
    durable = cleanupIntent;
    assert.equal(await cleanup(cleanupIntent), 'pending');

    const cleanupDraft = randomUUID();
    await sql`INSERT INTO document
      (id,owner_id,status,revision,resume_step,purge_generation,finalization_generation,last_meaningful_at,created_at,updated_at)
      VALUES (${cleanupDraft},${cleanupId},'DRAFT',0,1,0,0,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`.execute(
      db,
    );
    // Deliberately bypass fixture readiness to exercise the FK rollback backstop.
    domainReady = true;
    await assert.rejects(cleanup(cleanupIntent));
    const heldFence = await sql`SELECT user_id FROM identity_delete_fence
      WHERE user_id = ${cleanupId}`.execute(db);
    const heldCredentialQuery = sql`SELECT id FROM account WHERE userId = ${cleanupId}`;
    const heldCredential = await heldCredentialQuery.execute(db);
    assert.equal(heldFence.rows.length, 1);
    assert.equal(heldCredential.rows.length, 1);
    await sql`DELETE FROM document WHERE id = ${cleanupDraft}`.execute(db);
    assert.equal(await cleanup(cleanupIntent), 'identity-rows-removed');
    assert.equal(await cleanup(cleanupIntent), 'identity-rows-removed');
    const removedUser = await sql`SELECT id FROM \`user\` WHERE id = ${cleanupId}`.execute(db);
    const removedAccountsQuery = sql`SELECT id FROM account WHERE userId = ${cleanupId}`;
    const removedAccounts = await removedAccountsQuery.execute(db);
    const removedGate = await sql`SELECT user_id FROM identity_token_gate
      WHERE user_id = ${cleanupId}`.execute(db);
    const removedChallenge = await sql`SELECT user_id FROM identity_delete_challenge
      WHERE user_id = ${cleanupId}`.execute(db);
    const removedFence = await sql`SELECT user_id FROM identity_delete_fence
      WHERE user_id = ${cleanupId}`.execute(db);
    const removedReset = await sql`SELECT id FROM verification
      WHERE identifier = ${'reset-password:' + reset}`.execute(db);
    for (const result of [
      removedUser,
      removedAccounts,
      removedGate,
      removedChallenge,
      removedFence,
      removedReset,
    ]) {
      assert.equal(result.rows.length, 0);
    }
    const oldLogin = await auth.handler(
      request('sign-in/email', { email: cleanupEmail, password }),
    );
    assert.equal(oldLogin.status, 401);
    const registered = await auth.handler(
      request('sign-up/email', { name: 'Fresh fixture', email: cleanupEmail, password }),
    );
    assert.equal(registered.status, 200);
    const fresh: { user: { id: string } } = await registered.json();
    assert.notEqual(fresh.user.id, cleanupId);
    const freshCookie = registered.headers
      .getSetCookie()
      .find((value) => value.includes('session_token='))
      ?.split(';')[0];
    assert.ok(freshCookie);
    const freshSessions = await sql<{
      id: string;
    }>`SELECT id FROM session WHERE userId = ${fresh.user.id}`.execute(db);
    const freshIdentity = { userId: fresh.user.id, sessionId: freshSessions.rows[0]!.id };
    assert.deepEqual(await operator(freshIdentity, freshCookie, password, operatorWork), {
      kind: 'ineligible',
    });
    assert.equal(operatorCalls, 1);
    console.info('DELETION_CONFIGURATION_OPERATOR_AUTHORITY_PASS');
    assert.equal(await bridge.reset(cleanupId, reset, password + '-new'), false);
    assert.equal(await bridge.verify(cleanupId, verify), false);
    assert.equal(await cleanup(cleanupIntent), 'identity-rows-removed');
    const freshUser = await sql`SELECT id FROM \`user\` WHERE id = ${fresh.user.id}`.execute(db);
    assert.equal(freshUser.rows.length, 1);
    console.info('DELETION_IDENTITY_ROWS_CLEANUP_REHEARSAL_PASS');
    console.info('DELETION_FENCE_AUTHORITY_REHEARSAL_PASS');
  } finally {
    await new Promise<void>((resolve, reject) =>
      pool.end((error) => (error ? reject(error) : resolve())),
    );
  }
}
