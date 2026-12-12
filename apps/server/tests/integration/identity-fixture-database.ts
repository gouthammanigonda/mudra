import assert from 'node:assert/strict';
import { loadConfig, type Config } from '../../src/app/config.js';
import { databasePoolOptions } from '../../src/infrastructure/database/database.js';

export const hostedDatabase = 'mudrahostidentitytest';
export const hostedRuntime = 'mudra_host_identity_app';
export const hostedMigrator = 'mudra_host_identity_migrator';
export const hostedTlsProbe = 'mudra_host_tls_probe';

export function hostedFixtureConfig(account: string): Config {
  if (process.env.MUDRA_HOSTED_IDENTITY_FIXTURE !== '1') {
    throw new Error('Hosted identity fixtures require explicit opt-in');
  }
  const config = loadConfig({ ...process.env, NODE_ENV: 'production' });
  if (config.DB_NAME !== hostedDatabase || config.DB_USER !== account || !config.DB_TLS_CA_FILE) {
    throw new Error('Unexpected hosted fixture schema, account or TLS settings');
  }
  return config;
}

export function identityFixturePoolOptions() {
  if (process.env.MUDRA_HOSTED_IDENTITY_FIXTURE === '1') {
    return databasePoolOptions(hostedFixtureConfig(hostedRuntime));
  }
  assert.equal(process.env.CI, 'true');
  const config = loadConfig();
  assert.equal(config.DB_NAME, 'mudra_test');
  return databasePoolOptions(config);
}
