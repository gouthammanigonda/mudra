import { betterAuth } from 'better-auth';
import { APIError, createAuthEndpoint, sessionMiddleware } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { z } from 'zod';
import { libraryPasswordLimits } from './password-policy.js';
import type { Pool } from 'mysql2/promise';
import type { Kysely } from 'kysely';
import { googleProvider, type GoogleCredentials } from './google-provider.js';

export interface IdentityConfig {
  database: Pool;
  origin: string;
  secret: string;
  allowInsecureLocalDevelopment?: boolean;
  google?: GoogleCredentials;
}

export interface GoogleCallbackScope {
  db: Kysely<Record<string, never>>;
  connection: Pick<Pool, 'execute'>;
  lockAccounts?: () => Promise<void>;
  checkAccountAuthority?: (userId: string) => Promise<boolean>;
  linking?: {
    checkProvider?: (identity: {
      subject: string;
      email: string;
      ownerId?: string;
    }) => Promise<boolean>;
  };
}

// Internal identity core. Do not mount public routes before F-01/F-02 controls pass.
export function createIdentity(config: IdentityConfig, callbackScope?: GoogleCallbackScope) {
  const origin = new URL(config.origin);
  const localDevelopment =
    config.allowInsecureLocalDevelopment === true &&
    origin.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
  if (
    origin.origin !== config.origin ||
    (origin.protocol !== 'https:' && !localDevelopment) ||
    Buffer.byteLength(config.secret, 'utf8') < 32
  ) {
    throw new Error('Invalid identity configuration');
  }

  const linking = callbackScope?.linking;
  return betterAuth({
    database: callbackScope
      ? { db: callbackScope.db, type: 'mysql', transaction: !linking }
      : config.database,
    baseURL: config.origin,
    basePath: '/api/auth',
    secret: config.secret,
    trustedOrigins: [config.origin],
    logger: { disabled: true },
    ...(config.google
      ? {
          socialProviders: {
            google: googleProvider(
              callbackScope?.connection ?? config.database,
              config.origin,
              config.google,
              callbackScope?.lockAccounts,
              linking?.checkProvider,
              callbackScope?.checkAccountAuthority,
            ),
          },
          account: {
            accountLinking: {
              enabled: Boolean(linking),
              disableImplicitLinking: true,
              updateUserInfoOnLink: false,
            },
            updateAccountOnSignIn: false,
            storeAccountCookie: false,
          },
        }
      : {}),
    plugins: linking
      ? [
          {
            id: 'mudra-internal-link-rotation',
            endpoints: {
              rotateGoogleLinkSession: createAuthEndpoint(
                '/internal/google-link/rotate',
                {
                  method: 'POST',
                  body: z.strictObject({ sessionId: z.string(), userId: z.string() }),
                  metadata: { scope: 'server' },
                  use: [sessionMiddleware],
                },
                async (ctx) => {
                  const previous = ctx.context.session;
                  if (
                    !linking?.checkProvider ||
                    previous.session.id !== ctx.body.sessionId ||
                    previous.user.id !== ctx.body.userId
                  )
                    throw new APIError('UNAUTHORIZED');
                  // Both adapter operations use the callback's open physical transaction.
                  await ctx.context.internalAdapter.deleteUserSessions(previous.user.id);
                  const session = await ctx.context.internalAdapter.createSession(previous.user.id);
                  if (!session) throw new APIError('INTERNAL_SERVER_ERROR');
                  await setSessionCookie(ctx, { session, user: previous.user });
                  return ctx.json({ sessionId: session.id });
                },
              ),
            },
          },
        ]
      : [],
    databaseHooks: {
      account: {
        ...(linking
          ? {
              update: {
                async before(account) {
                  if (account.providerId === 'google') return false;
                },
              },
            }
          : {}),
        create: {
          async before(account) {
            if (account.providerId !== 'google') return;
            // GA-04: retain only the provider identity, never bearer credentials.
            return {
              data: {
                ...account,
                accessToken: null,
                refreshToken: null,
                idToken: null,
                accessTokenExpiresAt: null,
                refreshTokenExpiresAt: null,
              },
            };
          },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      ...libraryPasswordLimits,
    },
    session: {
      expiresIn: 7 * 24 * 60 * 60,
      disableSessionRefresh: true,
      freshAge: 10 * 60,
      cookieCache: { enabled: false },
    },
    advanced: {
      useSecureCookies: !localDevelopment,
      ...(linking ? { cookies: { state: { name: 'better-auth.link_state' } } } : {}),
    },
  });
}
