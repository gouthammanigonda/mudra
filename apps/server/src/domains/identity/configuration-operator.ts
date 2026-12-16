import type { Pool } from 'mysql2';
import type { RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import type { RuntimeConfigDb } from '../../infrastructure/database/runtime-config-repository.js';
import { createIdentity, type IdentityConfig } from './identity.js';
import { withPinnedIdentityConnection } from './pinned-identity-connection.js';
import { lockUnfencedAccount } from './account-authority.js';
import { lockSession, readLockedSessionClock, type SessionIdentity } from './session-activity.js';

const badPassword = z.object({ code: z.literal('INVALID_PASSWORD') });
type Denied = { kind: 'unauthenticated' | 'ineligible' | 'invalid-credentials' };

export function createConfigurationOperator(
  locks: Pool,
  identity: IdentityConfig,
  ownerId?: string,
  deletionFenceEnabled = false,
) {
  return async function withVerifiedOperator<T>(
    account: SessionIdentity,
    cookie: string,
    password: string,
    work: (tx: RuntimeConfigDb) => Promise<T>,
  ): Promise<Denied | { kind: 'authorized'; value: T }> {
    if (ownerId !== account.userId) return { kind: 'ineligible' };
    return withPinnedIdentityConnection(locks, async ({ connection, db, lock }) => {
      // Serialize with password change, reset and explicit Google linking.
      await lock('mudra-identity-recovery:' + account.userId);
      await connection.query('SET SESSION innodb_lock_wait_timeout = 2');
      await connection.beginTransaction();
      let committed = false;
      try {
        const authorized = deletionFenceEnabled
          ? await lockUnfencedAccount(connection, account.userId, account)
          : await lockSession(connection, account);
        if (!authorized) return { kind: 'unauthenticated' };
        const scope = [account.userId, account.userId];
        const [users] = await connection.execute<RowDataPacket[]>(
          'SELECT emailVerified FROM `user` WHERE id = ? AND BINARY id = BINARY ? FOR UPDATE',
          scope,
        );
        if (users.length !== 1 || Number(users[0]?.emailVerified) !== 1)
          return { kind: 'ineligible' };
        const [credentials] = await connection.execute<RowDataPacket[]>(
          `SELECT id FROM account WHERE userId = ? AND BINARY userId = BINARY ?
           AND BINARY providerId = BINARY 'credential' AND password IS NOT NULL FOR UPDATE`,
          scope,
        );
        if (credentials.length !== 1) return { kind: 'invalid-credentials' };
        if (!(await readLockedSessionClock(connection, account)))
          return { kind: 'unauthenticated' };

        const auth = createIdentity(identity, { db, connection });
        const proof = await auth.api.verifyPassword({
          body: { password },
          headers: new Headers({ cookie, origin: identity.origin }),
          asResponse: true,
        });
        if (!proof.ok) {
          if (
            (proof.status === 400 || proof.status === 401) &&
            badPassword.safeParse(await proof.json()).success
          )
            return { kind: 'invalid-credentials' };
          throw new Error('Operator proof unavailable');
        }
        const result = await work(db);
        // A lock wait or password proof may have crossed the session deadline.
        if (!(await readLockedSessionClock(connection, account)))
          return { kind: 'unauthenticated' };
        await connection.commit();
        committed = true;
        return { kind: 'authorized', value: result };
      } finally {
        if (!committed) await connection.rollback();
      }
    });
  };
}
