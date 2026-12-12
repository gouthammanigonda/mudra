import {
  createConnection,
  type Connection,
  type ConnectionOptions,
  type RowDataPacket,
} from 'mysql2/promise';
import { databasePoolOptions } from '../../src/infrastructure/database/database.js';
import {
  hostedFixtureConfig,
  hostedMigrator,
  hostedRuntime,
  hostedTlsProbe,
} from './identity-fixture-database.js';

async function checkAccount(connection: Connection, account: string) {
  const [identities] = await connection.query<RowDataPacket[]>(
    "SELECT SUBSTRING_INDEX(CURRENT_USER(), '@', 1) AS account",
  );
  if (identities[0]?.account !== account)
    throw new Error('Unexpected authenticated fixture account');
  const [transport] = await connection.query<RowDataPacket[]>(
    "SHOW SESSION STATUS LIKE 'Ssl_cipher'",
  );
  if (!transport[0]?.Value) throw new Error('Fixture connection did not negotiate TLS');
  const [policy] = await connection.query<RowDataPacket[]>('SHOW CREATE USER CURRENT_USER()');
  // This statement can include password hashes. Inspect it in memory without printing results.
  const definition = Object.values(policy[0] ?? {})[0];
  if (typeof definition !== 'string' || !/\bREQUIRE SSL\b/.test(definition)) {
    throw new Error('Fixture account does not have REQUIRE SSL');
  }
}

async function checkEmptySchema(connection: Connection) {
  const [tables] = await connection.query<RowDataPacket[]>('SHOW TABLES');
  const expected = [
    'account',
    'identity_token_gate',
    'kysely_migration',
    'kysely_migration_lock',
    'rate_limit_counter',
    'session',
    'user',
    'verification',
  ];
  const found = tables.map((row) => Object.values(row)[0]).sort();
  if (found.join(',') !== expected.join(','))
    throw new Error('Unexpected fixture schema inventory');
  // All identifiers are fixed, and Kysely metadata is expected to be populated after migration.
  for (const table of expected.filter((name) => !name.startsWith('kysely_'))) {
    const [rows] = await connection.query<RowDataPacket[]>('SELECT 1 FROM ?? LIMIT 1', [table]);
    if (rows.length) throw new Error('Identity fixture requires an empty migrated schema');
  }
}

async function withConnection(
  options: ConnectionOptions,
  check: (connection: Connection) => Promise<void>,
) {
  const connection = await createConnection(options);
  try {
    await check(connection);
  } finally {
    await connection.end();
  }
}

async function run(mode: string) {
  if (mode === 'tls-probe') {
    const config = hostedFixtureConfig(hostedTlsProbe);
    const { ssl } = databasePoolOptions(config);
    const options = {
      host: config.DB_HOST,
      port: config.DB_PORT,
      user: config.DB_USER,
      password: config.DB_PASSWORD,
      connectTimeout: 3000,
    };
    if (!ssl) throw new Error('TLS options required for the positive control');
    // This dedicated disposable account must have no grants, role or schema access.
    await withConnection({ ...options, ssl }, async (connection) => {
      await checkAccount(connection, hostedTlsProbe);
      const [grants] = await connection.query<RowDataPacket[]>('SHOW GRANTS');
      const grant = Object.values(grants[0] ?? {})[0];
      if (
        grants.length !== 1 ||
        typeof grant !== 'string' ||
        !/^GRANT USAGE ON \*\.\* TO `mudra_host_tls_probe`@`[^`]+`$/.test(grant)
      ) {
        throw new Error('Plaintext probe requires a dedicated account without privileges');
      }
    });
    console.log('TLS probe: verified TLS, account policy and zero-grant positive control');
    let plaintextConnection: Connection;
    try {
      // Only the dedicated disposable probe credential can reach this branch.
      plaintextConnection = await createConnection(options);
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'ER_ACCESS_DENIED_ERROR' || code === 'ER_SECURE_TRANSPORT_REQUIRED') {
        await withConnection({ ...options, ssl }, (connection) =>
          checkAccount(connection, hostedTlsProbe),
        );
        console.log(
          'TLS probe: the same zero-privilege fixture authenticated over TLS and was denied without TLS',
        );
        return;
      }
      throw new Error('Unexpected plaintext probe result', { cause: error });
    }
    await plaintextConnection.end();
    throw new Error('Managed server accepted plaintext authentication for a TLS-only fixture');
  }

  if (mode !== 'runtime' && mode !== 'migrator')
    throw new Error('Select tls-probe, runtime or migrator');
  const account = mode === 'runtime' ? hostedRuntime : hostedMigrator;
  const options = databasePoolOptions(hostedFixtureConfig(account));
  await withConnection(options, async (connection) => {
    await checkAccount(connection, account);
    if (mode === 'runtime') {
      const [result] = await connection.query<RowDataPacket[]>('SHOW GRANTS');
      const grants = result.map((row) => String(Object.values(row)[0]));
      const allowed = [
        /^GRANT USAGE ON \*\.\* TO `mudra_host_identity_app`@`[^`]+`$/,
        /^GRANT SELECT, INSERT, UPDATE, DELETE ON `mudrahostidentitytest`\.\* TO `mudra_host_identity_app`@`[^`]+`$/,
      ];
      if (
        grants.length !== allowed.length ||
        !allowed.every((pattern) => grants.some((grant) => pattern.test(grant)))
      ) {
        throw new Error('Unexpected fixture runtime grants');
      }
      await checkEmptySchema(connection);
    }
  });
  console.log('TLS fixture check passed for ' + mode);
}

const mode = process.argv[2] ?? '';
try {
  await run(mode);
} catch (error) {
  // Keep diagnostics to fixed driver codes. Error text can carry SQL or identity data.
  const failure = error as { code?: string; cause?: { code?: string } };
  const code = failure.code ?? failure.cause?.code;
  const safeCodes = [
    'ECONNREFUSED',
    'ETIMEDOUT',
    'ER_ACCESS_DENIED_ERROR',
    'ER_DBACCESS_DENIED_ERROR',
    'ER_SECURE_TRANSPORT_REQUIRED',
    'HANDSHAKE_SSL_ERROR',
  ];
  console.error(
    'Hosted identity preflight failed for ' +
      (['tls-probe', 'runtime', 'migrator'].includes(mode) ? mode : 'invalid mode') +
      (code && safeCodes.includes(code) ? ' (' + code + ')' : ''),
  );
  process.exitCode = 1;
}
