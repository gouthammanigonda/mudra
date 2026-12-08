import { betterAuth } from 'better-auth';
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

interface GoogleCallbackScope {
  db: Kysely<Record<string, never>>;
  connection: Pick<Pool, 'execute'>;
  lockAccounts: () => Promise<void>;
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

  return betterAuth({
    database: callbackScope
      ? { db: callbackScope.db, type: 'mysql', transaction: true }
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
            ),
          },
          account: {
            accountLinking: { enabled: false, disableImplicitLinking: true },
            updateAccountOnSignIn: false,
            storeAccountCookie: false,
          },
        }
      : {}),
    databaseHooks: {
      account: {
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
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    session: {
      expiresIn: 7 * 24 * 60 * 60,
      disableSessionRefresh: true,
      freshAge: 10 * 60,
      cookieCache: { enabled: false },
    },
    advanced: { useSecureCookies: !localDevelopment },
  });
}
