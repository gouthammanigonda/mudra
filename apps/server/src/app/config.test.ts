import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { databasePoolOptions } from '../infrastructure/database/database.js';
import { loadConfig } from './config.js';

const local = {
  NODE_ENV: 'test',
  DB_HOST: '127.0.0.1',
  DB_NAME: 'mudra_test',
  DB_USER: 'fixture',
  DB_PASSWORD: 'synthetic-only',
};
const caPath = '/run/secrets/mudra-db-ca.pem';

test('preserves the loopback development pool without TLS', () => {
  const config = loadConfig(local);
  expect(databasePoolOptions(config)).toMatchObject({
    host: '127.0.0.1',
    timezone: 'Z',
    connectionLimit: 4,
    connectTimeout: 3000,
  });
  expect(databasePoolOptions(config).ssl).toBeUndefined();
});

test('rejects missing TLS for non-loopback and production even on loopback', () => {
  for (const env of [
    { ...local, DB_HOST: 'mudra-db.internal' },
    { ...local, DB_HOST: '10.0.1.21' },
    { ...local, NODE_ENV: 'production' },
  ]) {
    expect(() => loadConfig(env)).toThrow('Database TLS configuration required');
  }
});

test('requires a DNS name and absolute CA path for TLS', () => {
  for (const env of [
    { ...local, DB_TLS_CA_FILE: caPath },
    { ...local, DB_HOST: '10.0.1.21', DB_TLS_CA_FILE: caPath },
    { ...local, DB_HOST: 'mudra-db.internal', DB_TLS_CA_FILE: 'relative.pem' },
    { ...local, DB_HOST: 'mudra-db.internal:3306', DB_TLS_CA_FILE: caPath },
    { ...local, DB_HOST: 'mudra-db.internal', DB_TLS_CA_FILE: '' },
  ]) {
    expect(() => loadConfig(env)).toThrow();
  }
  expect(
    loadConfig({
      ...local,
      NODE_ENV: 'production',
      DB_HOST: 'mudra-db.internal',
      DB_TLS_CA_FILE: caPath,
    }).DB_TLS_CA_FILE,
  ).toBe(caPath);
});

test('missing or invalid CA fails closed before opening the pool', () => {
  const folder = mkdtempSync(join(tmpdir(), 'mudra-ca-test-'));
  try {
    const missing = join(folder, 'missing.pem');
    const invalid = join(folder, 'invalid.pem');
    writeFileSync(invalid, 'not a certificate');
    for (const path of [missing, invalid]) {
      const config = loadConfig({
        ...local,
        DB_HOST: 'mudra-db.internal',
        DB_TLS_CA_FILE: path,
      });
      expect(() => databasePoolOptions(config)).toThrow('Invalid database CA certificate');
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('pool validation also rejects a direct non-loopback config without TLS', () => {
  const config = loadConfig(local);
  expect(() => databasePoolOptions({ ...config, DB_HOST: 'mudra-db.internal' })).toThrow(
    'Database TLS configuration required',
  );
});

test('operator binding is optional and preserves the exact immutable account ID', () => {
  expect(loadConfig(local).MUDRA_CONFIG_OWNER_USER_ID).toBeUndefined();
  expect(
    loadConfig({ ...local, MUDRA_CONFIG_OWNER_USER_ID: 'Owner_123-ABC' })
      .MUDRA_CONFIG_OWNER_USER_ID,
  ).toBe('Owner_123-ABC');
  for (const value of ['', ' Owner_123', 'Owner_123 ', 'owner@example.invalid', 'a'.repeat(37)]) {
    expect(() => loadConfig({ ...local, MUDRA_CONFIG_OWNER_USER_ID: value })).toThrow(
      'Invalid server configuration',
    );
  }
});
