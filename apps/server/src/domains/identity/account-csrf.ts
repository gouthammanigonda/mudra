import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Pool as LockPool } from 'mysql2';
import type { Pool } from 'mysql2/promise';
import { z } from 'zod';
import type { createIdentity } from './identity.js';
import { checkSessionActivity } from './session-activity.js';
import { withAccountAuthority } from './account-authority.js';

const sessionData = z.object({
  user: z.object({
    id: z.string().min(1),
    email: z.email(),
    emailVerified: z.boolean(),
    name: z.string(),
  }),
  session: z.object({ id: z.string().min(1), userId: z.string().min(1), expiresAt: z.string() }),
});

type AccountContext = {
  userId: string;
  sessionId: string;
  email: string;
  emailVerified: boolean;
  name: string;
  expiresAt: string;
};
type Authorization =
  | { kind: 'authorized'; account: AccountContext }
  | { kind: 'unauthenticated' | 'origin' | 'csrf' };

interface Config {
  origin: string;
  database: Pool;
  auth: ReturnType<typeof createIdentity>;
  key: Buffer;
  authorityPool?: LockPool;
}

// Account-only CSRF proof, independent of guest sessions. The HMAC is not authentication;
// resolve a fresh library-owned cookie session and check DB activity on every operation.
export function createAccountCsrf(config: Config) {
  const origin = new URL(config.origin);
  if (origin.origin !== config.origin || origin.protocol !== 'https:' || config.key.length < 32) {
    throw new Error('Invalid account CSRF configuration');
  }
  const key = Buffer.from(config.key);

  function proof(account: AccountContext): string {
    return createHmac('sha256', key)
      .update(
        JSON.stringify(['mudra-account-csrf-v1', config.origin, account.userId, account.sessionId]),
      )
      .digest('base64url');
  }

  async function resolve(request: Request): Promise<AccountContext | null> {
    if (new URL(request.url).origin !== config.origin || request.headers.has('authorization'))
      return null;
    const cookie = request.headers.get('cookie');
    if (!cookie) return null;
    const response = await config.auth.handler(
      new Request(config.origin + '/api/auth/get-session', {
        headers: { cookie },
      }),
    );
    if (!response.ok) {
      if (response.status >= 500) throw new Error('Session resolution unavailable');
      return null;
    }
    const body: unknown = await response.json();
    if (body === null) return null;
    const parsed = sessionData.parse(body);
    if (parsed.user.id !== parsed.session.userId) return null;
    const account: AccountContext = {
      userId: parsed.user.id,
      sessionId: parsed.session.id,
      email: parsed.user.email,
      emailVerified: parsed.user.emailVerified,
      name: parsed.user.name,
      expiresAt: new Date(parsed.session.expiresAt).toISOString(),
    };
    if (config.authorityPool) {
      const authority = await withAccountAuthority(
        config.authorityPool,
        { userId: account.userId, session: account },
        async () => account,
      );
      return authority.kind === 'authorized' ? authority.value : null;
    }
    return (await checkSessionActivity(config.database, account, false)) ? account : null;
  }

  return {
    resolve,
    // Approved CORE-02 session projection from the exact same resolved session as the proof.
    async inspect(request: Request) {
      const suppliedOrigin = request.headers.get('origin');
      if (
        request.method !== 'GET' ||
        (suppliedOrigin !== null && suppliedOrigin !== config.origin) ||
        request.headers.get('x-mudra-csrf') !== 'bootstrap'
      )
        return null;
      const account = await resolve(request);
      return account
        ? {
            user: {
              id: account.userId,
              name: account.name,
              email: account.email,
              emailVerified: account.emailVerified,
            },
            session: { expiresAt: account.expiresAt },
            csrfToken: proof(account),
          }
        : null;
    },
    // Internal signup handoff; no activity touch.
    async bootstrap(request: Request): Promise<string | null> {
      const suppliedOrigin = request.headers.get('origin');
      if (
        request.method !== 'GET' ||
        (suppliedOrigin !== null && suppliedOrigin !== config.origin) ||
        request.headers.get('x-mudra-csrf') !== 'bootstrap'
      )
        return null;
      const account = await resolve(request);
      return account ? proof(account) : null;
    },

    async authorize(request: Request): Promise<Authorization> {
      if (
        request.method === 'GET' ||
        request.method === 'HEAD' ||
        new URL(request.url).origin !== config.origin ||
        request.headers.get('origin') !== config.origin
      )
        return { kind: 'origin' };
      const account = await resolve(request);
      if (!account) return { kind: 'unauthenticated' };
      const supplied = request.headers.get('x-mudra-csrf');
      // SHA-256 base64url is exactly 43 ASCII characters; reject duplicate/merged headers.
      if (
        !supplied ||
        !/^[A-Za-z0-9_-]{43}$/.test(supplied) ||
        !timingSafeEqual(Buffer.from(supplied), Buffer.from(proof(account)))
      ) {
        return { kind: 'csrf' };
      }
      return { kind: 'authorized', account };
    },
  };
}
