import { createHmac, randomUUID } from 'node:crypto';
import type { Pool as LockPool } from 'mysql2';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { currentPasswordSchema } from './password-policy.js';
import { createIdentity, type IdentityConfig } from './identity.js';
import type { createAccountCsrf } from './account-csrf.js';
import type { createRateLimiter } from './rate-limit.js';
import { lockSession, readLockedSessionClock, type SessionIdentity } from './session-activity.js';
import { withPinnedIdentityConnection } from './pinned-identity-connection.js';
import { lockUnfencedAccount } from './account-authority.js';
import {
  accountSessionName,
  linkFailurePath,
  linkStateName,
  linkSuccessPath,
  safeCookie,
  validatedGoogleStart,
} from './google-http-boundary.js';
import type { GoogleCredentials } from './google-provider.js';

const startPolicy = { name: 'google-link-start-ip-v1', limit: 30, windowSeconds: 900 };
const passwordPolicy = { name: 'google-link-password-v1', limit: 5, windowSeconds: 900 };
const accountProof = z.strictObject({
  userId: z.string().min(1),
  sessionId: z.string().min(1),
  email: z.email(),
  credentialProof: z.string().regex(/^[a-f0-9]{64}$/),
});

interface Config {
  identity: IdentityConfig & { google: GoogleCredentials };
  locks: LockPool;
  proofKey: Buffer;
  csrf: ReturnType<typeof createAccountCsrf>;
  limiter: ReturnType<typeof createRateLimiter>;
  deletionFenceEnabled?: boolean;
}

type StartResult =
  | { kind: 'started'; url: string; cookie: string }
  | { kind: 'limited'; retryAfterSeconds: number }
  | {
      kind: 'unauthenticated' | 'ineligible' | 'invalid-password' | 'conflict' | 'csrf' | 'origin';
    };

type FinishResult = { kind: 'linked'; cookie?: string } | { kind: 'denied' };

export function createGoogleLink(config: Config) {
  const { identity, locks, proofKey, csrf, limiter } = config;
  const { origin, google } = identity;
  const hmac = (purpose: string, ...parts: string[]) =>
    createHmac('sha256', proofKey)
      .update(JSON.stringify([purpose, ...parts]))
      .digest('hex');
  const identifier = (state: string) => 'mudra:google-link:' + hmac('state', state);
  const credentialLock = (userId: string) => 'mudra-identity-recovery:' + userId;

  async function verifiedAccount(
    connection: Pick<PoolConnection, 'execute'>,
    account: SessionIdentity,
  ) {
    if (!(await lockSession(connection, account))) return { kind: 'unauthenticated' } as const;
    if (
      config.deletionFenceEnabled &&
      !(await lockUnfencedAccount(connection, account.userId, account))
    )
      return { kind: 'unauthenticated' } as const;
    const scope = [account.userId, account.userId];
    const [users] = await connection.execute<RowDataPacket[]>(
      'SELECT email, emailVerified FROM `user` WHERE id = ? AND BINARY id = BINARY ? FOR UPDATE',
      scope,
    );
    const user = users[0];
    if (users.length !== 1 || !user?.emailVerified || typeof user.email !== 'string')
      return { kind: 'ineligible' } as const;

    const [accounts] = await connection.execute<RowDataPacket[]>(
      `SELECT id, password FROM account WHERE userId = ? AND BINARY userId = BINARY ?
       AND BINARY providerId = BINARY 'credential' AND password IS NOT NULL FOR UPDATE`,
      scope,
    );
    const credential = accounts[0];
    if (
      accounts.length !== 1 ||
      typeof credential?.id !== 'string' ||
      typeof credential.password !== 'string'
    )
      return { kind: 'ineligible' } as const;
    if (!(await readLockedSessionClock(connection, account)))
      return { kind: 'unauthenticated' } as const;
    return {
      kind: 'verified',
      email: user.email.toLowerCase(),
      credentialProof: hmac('credential', credential.id, credential.password),
    } as const;
  }

  async function authorizeByPassword(request: Request, account: SessionIdentity, password: string) {
    return withPinnedIdentityConnection(
      locks,
      async ({ connection, db, lock }): Promise<StartResult> => {
        await lock(credentialLock(account.userId));
        await connection.beginTransaction();
        let committed = false;
        try {
          const verified = await verifiedAccount(connection, account);
          if (verified.kind !== 'verified') return verified;
          const cookie = request.headers.get('cookie') ?? '';
          const auth = createIdentity(identity, { db, connection, linking: {} });
          const verifiedPassword = await auth.api.verifyPassword({
            body: { password },
            headers: new Headers({ cookie, origin }),
            asResponse: true,
          });
          if (!verifiedPassword.ok) {
            const failure: unknown = await verifiedPassword.json();
            const invalid = z.object({ code: z.literal('INVALID_PASSWORD') }).safeParse(failure);
            if (
              invalid.success &&
              (verifiedPassword.status === 400 || verifiedPassword.status === 401)
            )
              return { kind: 'invalid-password' };
            throw new Error('Google linking password verification unavailable');
          }
          if (!(await readLockedSessionClock(connection, account)))
            return { kind: 'unauthenticated' };
          const [existing] = await connection.execute<RowDataPacket[]>(
            "SELECT id FROM account WHERE userId = ? AND BINARY userId = BINARY ? AND BINARY providerId = BINARY 'google'",
            [account.userId, account.userId],
          );
          if (existing.length > 1) return { kind: 'conflict' };
          const response = await auth.handler(
            new Request(origin + '/api/auth/link-social', {
              method: 'POST',
              headers: { cookie, origin, 'content-type': 'application/json' },
              body: JSON.stringify({
                provider: 'google',
                callbackURL: origin + linkSuccessPath,
                errorCallbackURL: origin + linkFailurePath,
                disableRedirect: true,
              }),
            }),
          );
          const start = await validatedGoogleStart(
            response,
            { origin, clientId: google.clientId },
            linkStateName,
          );
          if (!(await readLockedSessionClock(connection, account)))
            return { kind: 'unauthenticated' };
          // The proof is server-side and records a credential fingerprint, never a password.
          await connection.execute(
            `INSERT INTO verification (id, identifier, value, expiresAt)
           VALUES (?, ?, ?, CURRENT_TIMESTAMP(3) + INTERVAL 5 MINUTE)`,
            [
              randomUUID(),
              identifier(start.state),
              JSON.stringify({
                userId: account.userId,
                sessionId: account.sessionId,
                email: verified.email,
                credentialProof: verified.credentialProof,
              }),
            ],
          );
          await connection.commit();
          committed = true;
          return { kind: 'started', url: start.url, cookie: start.cookie };
        } finally {
          if (!committed) await connection.rollback();
        }
      },
    );
  }

  return {
    async start(request: Request, ip: string, password: string): Promise<StartResult> {
      if (!currentPasswordSchema.safeParse(password).success)
        throw new Error('Invalid password proof input');
      const permission = await csrf.authorize(request);
      if (permission.kind !== 'authorized') return permission;
      const account = permission.account;
      if (!account.emailVerified) return { kind: 'ineligible' };
      const peer = await limiter.consume(startPolicy, [ip]);
      if (!peer.allowed) return { kind: 'limited', retryAfterSeconds: peer.retryAfterSeconds };
      const failure = await limiter.reserveFailure(passwordPolicy, [account.userId, ip]);
      if (!failure.allowed)
        return { kind: 'limited', retryAfterSeconds: failure.retryAfterSeconds };
      const result = await authorizeByPassword(request, account, password);
      if (result.kind === 'started') {
        try {
          await failure.releaseOnSuccess?.();
        } catch {
          // The start is committed; keep the reservation if the refund fails.
        }
      }
      return result;
    },

    async finish(input: {
      state: string;
      callbackUrl: string;
      stateCookie: string | null;
      request: Request;
      cancelled: boolean;
    }): Promise<FinishResult | null> {
      const key = identifier(input.state);
      return withPinnedIdentityConnection(locks, async ({ connection, db, lock }) => {
        // The shared per-state lock also excludes an overlapping sign-in callback.
        await lock('mudra-google-state:' + input.state);
        const [rows] = await connection.execute<RowDataPacket[]>(
          'SELECT id, value FROM verification WHERE identifier = ? AND BINARY identifier = BINARY ?',
          [key, key],
        );
        if (!rows.length) return null;
        if (rows.length !== 1 || !input.stateCookie) return { kind: 'denied' };
        const record = rows[0]!;
        const parsed = accountProof.safeParse(JSON.parse(record.value as string));
        if (!parsed.success) return { kind: 'denied' };
        const proof = parsed.data;
        const browser = await csrf.resolve(input.request);
        if (
          !browser ||
          browser.userId !== proof.userId ||
          browser.sessionId !== proof.sessionId ||
          !browser.emailVerified ||
          browser.email.toLowerCase() !== proof.email
        )
          return { kind: 'denied' };

        // Commit one-time consumption before the exchange, even if linking later rolls back.
        const [claimed] = await connection.execute<ResultSetHeader>(
          'UPDATE verification SET value = ? WHERE id = ? AND expiresAt > CURRENT_TIMESTAMP(3)',
          ['null', record.id],
        );
        if (claimed.affectedRows !== 1 || input.cancelled) return { kind: 'denied' };

        let transaction = false;
        let matched: { subject: string; alreadyLinked: boolean } | undefined;
        try {
          const auth = createIdentity(identity, {
            db,
            connection,
            lockAccounts: async () => {
              // The library calls this after exchanging the code and verifying the claims.
              await lock('mudra-google-accounts');
              await lock(credentialLock(proof.userId));
              await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
              await connection.beginTransaction();
              transaction = true;
            },
            linking: {
              async checkProvider(provider) {
                if (
                  !transaction ||
                  provider.email !== proof.email ||
                  (provider.ownerId !== undefined && provider.ownerId !== proof.userId)
                )
                  return false;
                const verified = await verifiedAccount(connection, proof);
                if (
                  verified.kind !== 'verified' ||
                  verified.email !== proof.email ||
                  verified.credentialProof !== proof.credentialProof
                )
                  return false;
                const [fresh] = await connection.execute<RowDataPacket[]>(
                  'SELECT id FROM verification WHERE id = ? AND expiresAt > CURRENT_TIMESTAMP(3)',
                  [record.id],
                );
                if (fresh.length !== 1) return false;
                const [providers] = await connection.execute<RowDataPacket[]>(
                  "SELECT accountId FROM account WHERE userId = ? AND BINARY userId = BINARY ? AND BINARY providerId = BINARY 'google'",
                  [proof.userId, proof.userId],
                );
                const alreadyLinked = provider.ownerId === proof.userId;
                if (
                  providers.length !== Number(alreadyLinked) ||
                  (alreadyLinked && providers[0]?.accountId !== provider.subject)
                )
                  return false;
                matched = { subject: provider.subject, alreadyLinked };
                return true;
              },
            },
          });
          const response = await auth.handler(
            new Request(input.callbackUrl, {
              headers: { cookie: input.stateCookie },
            }),
          );
          if (
            !matched ||
            !transaction ||
            response.status !== 302 ||
            response.headers.get('location') !== origin + linkSuccessPath
          )
            return { kind: 'denied' };
          if (matched.alreadyLinked) {
            await connection.commit();
            transaction = false;
            return { kind: 'linked' };
          }

          const [linked] = await connection.execute<RowDataPacket[]>(
            `SELECT id FROM account WHERE userId = ? AND BINARY userId = BINARY ?
             AND BINARY providerId = BINARY 'google' AND BINARY accountId = BINARY ?
             AND accessToken IS NULL AND refreshToken IS NULL AND idToken IS NULL
             AND accessTokenExpiresAt IS NULL AND refreshTokenExpiresAt IS NULL`,
            [proof.userId, proof.userId, matched.subject],
          );
          if (linked.length !== 1) throw new Error('Google link was not safely attached');
          const rotation = await auth.api.rotateGoogleLinkSession({
            body: { userId: proof.userId, sessionId: proof.sessionId },
            headers: new Headers({ cookie: input.request.headers.get('cookie') ?? '' }),
            asResponse: true,
          });
          const replacement = rotation.headers
            .getSetCookie()
            .filter((value) => safeCookie(value, accountSessionName));
          const projection: unknown = await rotation.json();
          const next = z.object({ sessionId: z.string().min(1) }).safeParse(projection);
          if (
            !rotation.ok ||
            replacement.length !== 1 ||
            !next.success ||
            next.data.sessionId === proof.sessionId
          )
            throw new Error('Google link session rotation unavailable');
          const [sessions] = await connection.execute<RowDataPacket[]>(
            'SELECT id FROM session WHERE userId = ? AND BINARY userId = BINARY ? FOR UPDATE',
            [proof.userId, proof.userId],
          );
          if (sessions.length !== 1 || sessions[0]?.id !== next.data.sessionId)
            throw new Error('Google link session rotation incomplete');
          await connection.commit();
          transaction = false;
          return { kind: 'linked', cookie: replacement[0]! };
        } finally {
          if (transaction) await connection.rollback();
        }
      });
    },
  };
}
