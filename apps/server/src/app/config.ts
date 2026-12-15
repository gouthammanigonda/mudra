import { isIP } from 'node:net';
import { isAbsolute } from 'node:path';
import { z } from 'zod';

const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_TLS_CA_FILE: z.string().min(1).optional(),
  MUDRA_CONFIG_OWNER_USER_ID: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,36}$/)
    .optional(),
});
export type Config = z.infer<typeof schema>;

function isDnsName(host: string) {
  return (
    isIP(host) === 0 &&
    host.length <= 253 &&
    host.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
  );
}

// mysql2 v3.23.1 explicitly verifies the DNS identity when verifyIdentity is true.
// Do not rely on the driver's IP-address identity behavior or permit a TLS downgrade.
export function validateDatabaseTransport(
  config: Pick<Config, 'DB_HOST' | 'DB_TLS_CA_FILE'>,
  production = process.env.NODE_ENV === 'production',
) {
  if (config.DB_TLS_CA_FILE !== undefined) {
    if (!isAbsolute(config.DB_TLS_CA_FILE) || !isDnsName(config.DB_HOST)) {
      throw new Error('Invalid database TLS configuration');
    }
    return;
  }
  if (production || !['127.0.0.1', '::1'].includes(config.DB_HOST)) {
    throw new Error('Database TLS configuration required');
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env);
  if (!result.success) throw new Error('Invalid server configuration');
  validateDatabaseTransport(result.data, env.NODE_ENV === 'production');
  return result.data;
}
