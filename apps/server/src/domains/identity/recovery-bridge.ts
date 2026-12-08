import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { betterAuth } from 'better-auth';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import type { Pool as LockPool, PoolConnection as RawConnection } from 'mysql2';
import { Kysely, MysqlDialect } from 'kysely';
import {
  createIdentityTokenGate,
  tokenGateClock,
  type IdentityTokenPurpose,
  type TokenGateConnection,
} from './token-gate.js';

interface RecoveryConfig {
  database: Pool;
  // Separate bounded connection pool for named locks; library queries must not wait on it.
  locks: LockPool;
  origin: string;
  secret: string;
  gateKey: Buffer;
}

interface Capture {
  userId: string;
  purpose: IdentityTokenPurpose;
  token?: string;
}

// Internal bridge only. Account resolution, admission, delivery and HTTP contracts are separate.
export function createRecoveryBridge(config: RecoveryConfig) {
  if (
    new URL(config.origin).origin !== config.origin ||
    !config.origin.startsWith('https://') ||
    Buffer.byteLength(config.secret) < 32
  ) {
    throw new Error('Invalid recovery configuration');
  }
  const gate = createIdentityTokenGate(config.database, config.gateKey);
  const captures = new AsyncLocalStorage<Capture>();
  function capture(userId: string, purpose: IdentityTokenPurpose, token: string) {
    const context = captures.getStore();
    if (
      !context ||
      context.userId !== userId ||
      context.purpose !== purpose ||
      context.token ||
      !token ||
      Buffer.byteLength(token) > 8192
    ) {
      throw new Error('Unexpected recovery callback');
    }
    context.token = token;
  }
  const makeAuth = (db: Kysely<Record<string, never>>) =>
    betterAuth({
      database: { db, type: 'mysql', transaction: false },
      baseURL: config.origin,
      basePath: '/api/auth',
      secret: config.secret,
      trustedOrigins: [config.origin],
      logger: { disabled: true },
      emailAndPassword: {
        enabled: true,
        minPasswordLength: 12,
        maxPasswordLength: 128,
        resetPasswordTokenExpiresIn: 1800,
        revokeSessionsOnPasswordReset: true,
        sendResetPassword: async ({ user, token }) => {
          capture(user.id, 'RESET_PASSWORD', token);
        },
      },
      emailVerification: {
        expiresIn: 86400,
        sendOnSignUp: false,
        autoSignInAfterVerification: false,
        sendVerificationEmail: async ({ user, url }) => {
          const parsed = new URL(url);
          if (parsed.origin !== config.origin || parsed.pathname !== '/api/auth/verify-email') {
            throw new Error('Unexpected verification URL');
          }
          capture(user.id, 'VERIFY_EMAIL', parsed.searchParams.get('token') ?? '');
        },
      },
      session: { expiresIn: 604800, disableSessionRefresh: true, cookieCache: { enabled: false } },
      advanced: { useSecureCookies: true },
    });

  // One physical connection owns the lock AND every gate/library write. Never reconnect mid-operation.
  async function locked<T>(
    userId: string,
    work: (connection: TokenGateConnection, db: Kysely<Record<string, never>>) => Promise<T>,
  ): Promise<T> {
    const raw = await new Promise<RawConnection>((resolve, reject) => {
      config.locks.getConnection((error, connection) =>
        error ? reject(error) : resolve(connection),
      );
    });
    const connection = raw.promise();
    const name = createHash('sha256')
      .update('mudra-identity-recovery:' + userId)
      .digest('hex');
    // Kysely's pool facade returns only the acquired physical connection; release is scope-owned.
    const pinned = new Proxy(raw, {
      get(target, property) {
        if (property === 'release') return () => {};
        const value: unknown = Reflect.get(target, property, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    const db = new Kysely<Record<string, never>>({
      dialect: new MysqlDialect({
        pool: {
          getConnection(callback) {
            callback(null, pinned);
          },
          end(callback) {
            callback(null);
          },
        },
      }),
    });
    try {
      const [rows] = await connection.execute<RowDataPacket[]>(
        'SELECT GET_LOCK(?, 5) AS acquired',
        [name],
      );
      if (Number(rows[0]?.acquired) !== 1) throw new Error('Recovery operation busy');
      return await work(connection, db);
    } finally {
      // Destroy, not release: uncertain lock/transaction state cannot contaminate the pool.
      raw.destroy();
      await db.destroy();
    }
  }

  // Better Auth performs adapter schema checks through db.connection(), which is not
  // supported on a Kysely Transaction. The scoped dialect already pins every query
  // to one physical connection, so use that connection's transaction explicitly.
  async function atomic<T>(connection: TokenGateConnection, work: () => Promise<T>): Promise<T> {
    await connection.beginTransaction();
    try {
      const result = await work();
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  }

  async function account(connection: TokenGateConnection, userId: string) {
    const [rows] = await connection.execute<RowDataPacket[]>(
      'SELECT email, emailVerified FROM `user` WHERE id = ? AND BINARY id = BINARY ?',
      [userId, userId],
    );
    if (rows.length !== 1 || typeof rows[0]?.email !== 'string') {
      throw new Error('Recovery account unavailable');
    }
    return { email: rows[0].email as string, verified: Boolean(rows[0].emailVerified) };
  }

  // Read only expiry metadata from the pinned library's token representation.
  // This is not token authentication: Better Auth still verifies the token at consumption.
  async function libraryDeadline(
    connection: TokenGateConnection,
    userId: string,
    purpose: IdentityTokenPurpose,
    token: string,
  ): Promise<number> {
    if (purpose === 'VERIFY_EMAIL') {
      const parts = token.split('.');
      if (parts.length !== 3 || !parts[1]) throw new Error('Invalid library verification format');
      const payload: unknown = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      if (
        !payload ||
        typeof payload !== 'object' ||
        !('exp' in payload) ||
        typeof payload.exp !== 'number' ||
        !Number.isSafeInteger(payload.exp * 1000)
      ) {
        throw new Error('Invalid library verification expiry');
      }
      return payload.exp * 1000;
    }
    // Pinned Better Auth 1.7.29 reset record shape; fail closed if a library upgrade changes it.
    const [rows] = await connection.execute<RowDataPacket[]>(
      "SELECT TIMESTAMPDIFF(MICROSECOND, '1970-01-01 00:00:00', expiresAt) DIV 1000 AS expiry_ms FROM verification WHERE identifier = ? AND BINARY identifier = BINARY ? AND BINARY value = BINARY ?",
      ['reset-password:' + token, 'reset-password:' + token, userId],
    );
    const value = Number(rows[0]?.expiry_ms);
    if (rows.length !== 1 || !Number.isSafeInteger(value) || value <= 0) {
      throw new Error('Library reset expiry unavailable');
    }
    return value;
  }

  function post(auth: ReturnType<typeof makeAuth>, path: string, body: object, cookie?: string) {
    return auth.handler(
      new Request(config.origin + '/api/auth/' + path, {
        method: 'POST',
        headers: {
          origin: config.origin,
          'content-type': 'application/json',
          ...(cookie ? { cookie } : {}),
        },
        body: JSON.stringify(body),
      }),
    );
  }

  // Internal RA-01–03 credential mutation; caller has already checked origin,
  // CSRF and admission. Recheck the exact active session under the shared guard.
  async function changePassword(
    identity: { userId: string; sessionId: string },
    cookie: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<
    | { kind: 'changed'; cookie: string }
    | { kind: 'unauthenticated' | 'ineligible' | 'invalid-credentials' }
  > {
    if (
      !cookie ||
      currentPassword.length < 1 ||
      currentPassword.length > 128 ||
      newPassword.length < 12 ||
      newPassword.length > 128
    ) {
      throw new Error('Invalid credential mutation input');
    }
    return locked(identity.userId, (connection, db) =>
      atomic(connection, async () => {
        const scope = [identity.sessionId, identity.sessionId, identity.userId, identity.userId];
        const exact = 'id = ? AND BINARY id = BINARY ? AND userId = ? AND BINARY userId = BINARY ?';
        const [held] = await connection.execute<RowDataPacket[]>(
          `SELECT id FROM session WHERE ${exact} FOR UPDATE`,
          scope,
        );
        if (held.length !== 1) return { kind: 'unauthenticated' };
        const [active] = await connection.execute<RowDataPacket[]>(
          `SELECT id FROM session WHERE ${exact}
           AND expiresAt > CURRENT_TIMESTAMP(3)
           AND createdAt > CURRENT_TIMESTAMP(3) - INTERVAL 7 DAY
           AND updatedAt > CURRENT_TIMESTAMP(3) - INTERVAL 24 HOUR
           AND updatedAt BETWEEN createdAt AND CURRENT_TIMESTAMP(3)
           FOR UPDATE`,
          scope,
        );
        if (active.length !== 1) return { kind: 'unauthenticated' };
        const auth = makeAuth(db);
        const readSession = async (sessionCookie: string) => {
          const response = await auth.handler(
            new Request(config.origin + '/api/auth/get-session', {
              headers: { cookie: sessionCookie },
            }),
          );
          if (!response.ok) throw new Error('Credential session resolution unavailable');
          return response.json();
        };
        const current = await readSession(cookie);
        if (
          current?.session?.id !== identity.sessionId ||
          current?.session?.userId !== identity.userId ||
          current?.user?.id !== identity.userId
        ) {
          return { kind: 'unauthenticated' };
        }
        if (!(await account(connection, identity.userId)).verified) return { kind: 'ineligible' };
        const [credentials] = await connection.execute<RowDataPacket[]>(
          `SELECT id FROM account WHERE userId = ? AND BINARY userId = BINARY ?
           AND BINARY providerId = BINARY 'credential' AND password IS NOT NULL FOR UPDATE`,
          [identity.userId, identity.userId],
        );
        if (credentials.length !== 1) return { kind: 'ineligible' };
        // Recheck idle/absolute deadline after any account-row lock wait.
        const [stillActive] = await connection.execute<RowDataPacket[]>(
          `SELECT id FROM session WHERE ${exact}
           AND expiresAt > CURRENT_TIMESTAMP(3)
           AND createdAt > CURRENT_TIMESTAMP(3) - INTERVAL 7 DAY
           AND updatedAt > CURRENT_TIMESTAMP(3) - INTERVAL 24 HOUR
           AND updatedAt BETWEEN createdAt AND CURRENT_TIMESTAMP(3)
           FOR UPDATE`,
          scope,
        );
        if (stillActive.length !== 1) return { kind: 'unauthenticated' };
        const result = await post(
          auth,
          'change-password',
          { currentPassword, newPassword, revokeOtherSessions: true },
          cookie,
        );
        if (!result.ok) {
          // Only a recognized credential rejection may escape as a normal denial.
          const failure = await result.json();
          if (
            (result.status === 400 || result.status === 401) &&
            failure?.code === 'INVALID_PASSWORD'
          ) {
            return { kind: 'invalid-credentials' };
          }
          throw new Error('Credential mutation unavailable');
        }
        const cookies = result.headers.getSetCookie();
        const replacements = cookies.filter((value) =>
          value.startsWith('__Secure-better-auth.session_token='),
        );
        if (replacements.length !== 1) throw new Error('Missing replacement session');
        const replacement = replacements[0]!;
        if (
          !/;\s*Secure(?:;|$)/i.test(replacement) ||
          !/;\s*HttpOnly(?:;|$)/i.test(replacement) ||
          !/;\s*SameSite=Lax(?:;|$)/i.test(replacement) ||
          !/;\s*Path=\/(?:;|$)/i.test(replacement) ||
          /;\s*Domain=/i.test(replacement)
        ) {
          throw new Error('Invalid replacement cookie attributes');
        }
        const next = await readSession(replacement.split(';')[0]!);
        if (
          !next?.session?.id ||
          next.session.id === identity.sessionId ||
          next.session.userId !== identity.userId ||
          next.user?.id !== identity.userId
        ) {
          throw new Error('Replacement identity unavailable');
        }
        const [sessions] = await connection.execute<RowDataPacket[]>(
          'SELECT id FROM session WHERE userId = ? AND BINARY userId = BINARY ? FOR UPDATE',
          [identity.userId, identity.userId],
        );
        if (sessions.length !== 1 || sessions[0]?.id !== next.session.id) {
          throw new Error('Credential session rotation incomplete');
        }
        // RT-01: consume the old reset gate before the credential transaction commits.
        // The same per-user guard also serializes token issuance and reset claims.
        await connection.execute(
          `UPDATE identity_token_gate SET consumed_at = UTC_TIMESTAMP(3)
           WHERE user_id = ? AND BINARY user_id = BINARY ?
             AND purpose = 'RESET_PASSWORD' AND consumed_at IS NULL`,
          [identity.userId, identity.userId],
        );
        return { kind: 'changed', cookie: replacement };
      }),
    );
  }

  return {
    changePassword,
    // Returned token is internal delivery material, never a browser response or log field.
    async issue(
      userId: string,
      purpose: IdentityTokenPurpose,
      cookie?: string,
    ): Promise<string | null> {
      return locked(userId, async (connection, db) => {
        const current = await account(connection, userId);
        if (purpose === 'VERIFY_EMAIL' && current.verified) return null;
        const auth = makeAuth(db);
        const context: Capture = { userId, purpose };
        const startedAt = await tokenGateClock(connection);
        const response = await captures.run(context, () =>
          purpose === 'VERIFY_EMAIL'
            ? post(auth, 'send-verification-email', { email: current.email }, cookie)
            : post(auth, 'request-password-reset', {
                email: current.email,
                redirectTo: config.origin + '/reset-password',
              }),
        );
        if (!response.ok || !context.token) return null;
        const libraryExpiry = await libraryDeadline(connection, userId, purpose, context.token);
        const deadline = Math.min(
          libraryExpiry,
          startedAt + (purpose === 'VERIFY_EMAIL' ? 86400000 : 1800000),
        );
        const issued = await gate.issue(userId, purpose, context.token, connection, deadline);
        return issued ? context.token : null;
      });
    },

    async reset(userId: string, token: string, password: string): Promise<boolean> {
      if (password.length < 12 || password.length > 128) return false;
      return locked(userId, async (connection, db) => {
        if (!(await gate.claim(userId, 'RESET_PASSWORD', token, connection))) return false;
        // Claim committed first. Library password change + session revocation share a transaction
        // on the lock-owning connection. A rejected or interrupted operation cannot commit partial writes.
        return atomic(connection, async () => {
          const result = await post(makeAuth(db), 'reset-password', {
            token,
            newPassword: password,
          });
          if (
            !result.ok ||
            result.headers.getSetCookie().some((value) => value.includes('session_token='))
          ) {
            throw new Error('Recovery reset rejected');
          }
          return true;
        });
      });
    },

    async verify(userId: string, token: string): Promise<boolean> {
      return locked(userId, async (connection, db) => {
        if (!(await gate.claim(userId, 'VERIFY_EMAIL', token, connection))) return false;
        // Internal library call only. Never expose a GET mutation to a browser/link scanner.
        const url = new URL('/api/auth/verify-email', config.origin);
        url.searchParams.set('token', token);
        return atomic(connection, async () => {
          await makeAuth(db).handler(new Request(url));
          if (!(await account(connection, userId)).verified)
            throw new Error('Verification rejected');
          return true;
        });
      });
    },
  };
}
