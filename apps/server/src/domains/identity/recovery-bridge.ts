import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { betterAuth } from 'better-auth';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { createIdentityTokenGate, type IdentityTokenPurpose } from './token-gate.js';

interface RecoveryConfig {
  database: Pool;
  // Separate bounded connection pool for named locks; library queries must not wait on it.
  locks: Pool;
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
    config.database === config.locks ||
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
  const auth = betterAuth({
    database: config.database,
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

  async function locked<T>(userId: string, work: () => Promise<T>): Promise<T> {
    const connection = await config.locks.getConnection();
    const name = createHash('sha256')
      .update('mudra-identity-recovery:' + userId)
      .digest('hex');
    let acquired = false;
    let discard = false;
    try {
      const [rows] = await connection.execute<RowDataPacket[]>(
        'SELECT GET_LOCK(?, 5) AS acquired',
        [name],
      );
      acquired = Number(rows[0]?.acquired) === 1;
      if (!acquired) throw new Error('Recovery operation busy');
      return await work();
    } catch (error) {
      // An ambiguous acquisition must never return a possibly lock-holding session to the pool.
      if (!acquired) discard = true;
      throw error;
    } finally {
      if (acquired) {
        try {
          const [rows] = await connection.execute<RowDataPacket[]>(
            'SELECT RELEASE_LOCK(?) AS released',
            [name],
          );
          if (Number(rows[0]?.released) !== 1) discard = true;
        } catch {
          discard = true;
        }
      }
      if (discard) connection.destroy();
      else connection.release();
    }
  }

  async function account(userId: string) {
    const [rows] = await config.database.execute<RowDataPacket[]>(
      'SELECT email, emailVerified FROM `user` WHERE id = ? AND BINARY id = BINARY ?',
      [userId, userId],
    );
    if (rows.length !== 1 || typeof rows[0]?.email !== 'string') {
      throw new Error('Recovery account unavailable');
    }
    return { email: rows[0].email as string, verified: Boolean(rows[0].emailVerified) };
  }

  function post(path: string, body: object, cookie?: string) {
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

  return {
    // Returned token is internal delivery material, never a browser response or log field.
    async issue(
      userId: string,
      purpose: IdentityTokenPurpose,
      cookie?: string,
    ): Promise<string | null> {
      return locked(userId, async () => {
        const current = await account(userId);
        if (purpose === 'VERIFY_EMAIL' && current.verified) return null;
        const context: Capture = { userId, purpose };
        const response = await captures.run(context, () =>
          purpose === 'VERIFY_EMAIL'
            ? post('send-verification-email', { email: current.email }, cookie)
            : post('request-password-reset', {
                email: current.email,
                redirectTo: config.origin + '/reset-password',
              }),
        );
        if (!response.ok || !context.token) return null;
        const issued = await gate.issue(userId, purpose, context.token);
        return issued ? context.token : null;
      });
    },

    async reset(userId: string, token: string, password: string): Promise<boolean> {
      if (password.length < 12 || password.length > 128) return false;
      return locked(userId, async () => {
        if (!(await gate.claim(userId, 'RESET_PASSWORD', token))) return false;
        const result = await post('reset-password', { token, newPassword: password });
        return (
          result.ok &&
          !result.headers.getSetCookie().some((value) => value.includes('session_token='))
        );
      });
    },

    async verify(userId: string, token: string): Promise<boolean> {
      return locked(userId, async () => {
        if (!(await gate.claim(userId, 'VERIFY_EMAIL', token))) return false;
        // Internal library call only. Never expose a GET mutation to a browser/link scanner.
        const url = new URL('/api/auth/verify-email', config.origin);
        url.searchParams.set('token', token);
        await auth.handler(new Request(url));
        return (await account(userId)).verified;
      });
    },
  };
}
