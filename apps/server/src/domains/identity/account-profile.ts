import type { Pool as LockPool } from 'mysql2';
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { withAccountAuthority } from './account-authority.js';
import { lockSession, readLockedSessionClock, type SessionIdentity } from './session-activity.js';

type SignInMethod = 'emailPassword' | 'google';

export function createAccountProfile(database: Pool, authorityPool?: LockPool) {
  async function readProfile(
    connection: Pick<PoolConnection, 'execute'>,
    identity: SessionIdentity,
    name?: string,
  ) {
    const scope = [identity.userId, identity.userId];
    if (!(await lockSession(connection, identity))) {
      return null;
    }
    // Keep session then account lock order aligned with credential changes.
    const [users] = await connection.execute<RowDataPacket[]>(
      `SELECT id, name, email, emailVerified FROM \`user\`
       WHERE id = ? AND BINARY id = BINARY ? ${name === undefined ? 'FOR SHARE' : 'FOR UPDATE'}`,
      scope,
    );
    const user = users[0];
    if (!user) {
      return null;
    }
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT COUNT(CASE WHEN BINARY providerId = BINARY 'credential'
                           AND password IS NOT NULL THEN 1 END) AS credentialCount,
              COUNT(CASE WHEN BINARY providerId = BINARY 'google' THEN 1 END) AS googleCount
       FROM account WHERE userId = ? AND BINARY userId = BINARY ?`,
      scope,
    );
    const methods = rows[0];
    if (!methods) throw new Error('Profile methods unavailable');

    // A request can wait for a name update past the idle or absolute deadline.
    if (!(await readLockedSessionClock(connection, identity))) {
      return null;
    }
    if (name !== undefined && name !== user.name) {
      await connection.execute(
        'UPDATE `user` SET name = ?, updatedAt = CURRENT_TIMESTAMP(3) WHERE id = ? AND BINARY id = BINARY ?',
        [name, ...scope],
      );
    }
    const credentialCount = Number(methods.credentialCount);
    const signInMethods: SignInMethod[] = [];
    if (credentialCount > 0) signInMethods.push('emailPassword');
    if (Number(methods.googleCount) > 0) signInMethods.push('google');
    const emailVerified = Boolean(user.emailVerified);
    const data = {
      id: user.id as string,
      name: name ?? (user.name as string),
      email: user.email as string,
      emailVerified,
      signInMethods,
      canChangePassword: emailVerified && credentialCount === 1,
    };
    return data;
  }

  return async (identity: SessionIdentity, name?: string) => {
    if (authorityPool) {
      // Recheck authority at the actual profile read/write, not only at HTTP admission.
      const result = await withAccountAuthority(
        authorityPool,
        { userId: identity.userId, session: identity },
        ({ connection }) => readProfile(connection, identity, name),
      );
      return result.kind === 'authorized' ? result.value : null;
    }

    const connection = await database.getConnection();
    try {
      await connection.beginTransaction();
      const result = await readProfile(connection, identity, name);
      if (result === null) await connection.rollback();
      else await connection.commit();
      return result;
    } catch {
      await connection.rollback();
      throw new Error('Account profile unavailable');
    } finally {
      connection.release();
    }
  };
}
