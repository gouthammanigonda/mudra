import { betterAuth } from 'better-auth';
import type { Pool } from 'mysql2/promise';

export interface IdentityConfig {
  database: Pool;
  origin: string;
  secret: string;
  allowInsecureLocalDevelopment?: boolean;
}

// Internal identity core. Do not mount public routes before F-01/F-02 controls pass.
export function createIdentity(config: IdentityConfig) {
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
    database: config.database,
    baseURL: config.origin,
    basePath: '/api/auth',
    secret: config.secret,
    trustedOrigins: [config.origin],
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
