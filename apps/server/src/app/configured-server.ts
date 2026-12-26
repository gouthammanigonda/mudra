import { sql } from 'kysely';
import type { RowDataPacket } from 'mysql2/promise';
import type { RuntimeConfigDb } from '../infrastructure/database/runtime-config-repository.js';
import { createIdentityComposition } from '../domains/identity/identity-composition.js';
import { operatorIdSchema } from '../domains/runtime-config/limits.js';
import { createApp } from './createApp.js';
import { createDraftComposition } from './draft-router.js';
import { createFileContentComposition, type ContentObjectStorage } from './file-content-router.js';
import { createFileOrderComposition } from './file-order-router.js';
import { createFileRemovalComposition } from './file-removal-router.js';
import { createUploadComposition } from './upload-router.js';
import { createExpensiveOperationAdmission } from '../infrastructure/resources/expensive-operation-admission.js';
import {
  createReadLifecycle,
  createRuntimeConfigReadComposition,
} from './runtime-config-prototype.js';

type UploadOptions = Parameters<typeof createUploadComposition>[0];

type Options = Parameters<typeof createIdentityComposition>[0] & {
  db: RuntimeConfigDb;
  ownerId?: string;
  configurationVersion?: 1 | 2;
  // Explicit development-only binding. Existing startup entrypoints omit it.
  controlledUpload?: {
    service: Omit<UploadOptions['service'], 'pool'>;
    multipartMaxBodyBytes: number;
  };
  // Only the disposable draft candidate enables this binding.
  controlledDraft?: Pick<Parameters<typeof createDraftComposition>[0], 'admit'>;
  // Explicit development-only binding for reorder, removal and content streaming.
  controlledDocumentFiles?: {
    storage: ContentObjectStorage;
    streamTimeoutMs: number;
    maxConcurrentStreams?: number;
    admitMutation: (
      userId: string,
      peer: string,
    ) => Promise<{ allowed: true } | { allowed: false; retryAfterSeconds: number }>;
  };
};

// Controlled application startup. The caller owns the existing pools and the HTTP listener.
export async function createConfiguredServer(options: Options) {
  const ownerId = operatorIdSchema.optional().parse(options.ownerId);
  for (const table of [
    'user',
    'account',
    'session',
    'verification',
    'rate_limit_counter',
    'identity_token_gate',
  ]) {
    await options.database.query('SELECT 1 FROM ?? LIMIT 0', [table]);
  }
  if (options.controlledDraft) {
    if (options.configurationVersion !== 2)
      throw new Error('Controlled drafts require configuration v2');
    for (const table of ['recipient', 'radio_group', 'field']) {
      await options.locks.promise().query('SELECT 1 FROM ?? LIMIT 0', [table]);
    }
  }
  if (options.controlledUpload && options.configurationVersion !== 2) {
    throw new Error('Controlled uploads require configuration v2');
  }
  if (
    options.controlledUpload ||
    options.ownerId !== undefined ||
    options.configurationVersion === 2
  ) {
    // Confirm identity, configuration and upload authority use one installed database.
    const statement = 'SELECT DATABASE() AS db_name, @@server_uuid AS server_id';
    const [identityTarget] = await options.database.query<RowDataPacket[]>(statement);
    const [uploadTarget] = await options.locks.promise().query<RowDataPacket[]>(statement);
    const configTarget = await sql<{ db_name: string; server_id: string }>`
      SELECT DATABASE() AS db_name, @@server_uuid AS server_id`.execute(options.db);
    const target = configTarget.rows[0];
    if (
      !target?.db_name ||
      !target.server_id ||
      [identityTarget[0], uploadTarget[0]].some(
        (row) => row?.db_name !== target.db_name || row?.server_id !== target.server_id,
      )
    )
      throw new Error('Controlled upload database mismatch');
  }
  if (options.controlledUpload) {
    // Read installed tables only; do not migrate or use an alternate upload database.
    for (const table of [
      'identity_delete_fence',
      'document',
      'storage_object',
      'upload_reservation',
      'document_file',
      'document_page',
      'idempotency_record',
    ]) {
      await options.locks.promise().query('SELECT 1 FROM ?? LIMIT 0', [table]);
    }
  }
  const identity = createIdentityComposition(options);
  const configuration = await createRuntimeConfigReadComposition({
    db: options.db,
    locks: options.locks,
    identity: options,
    csrfKey: options.csrfKey,
    rateKey: options.rateKey,
    accountCsrf: identity.csrf,
    ...(options.deletionRecovery ? { deletionFenceEnabled: true } : {}),
    ...(options.configurationVersion === undefined
      ? {}
      : { configurationVersion: options.configurationVersion }),
    ...(ownerId === undefined ? {} : { ownerId }),
    ...(options.peerMode === undefined ? {} : { peerMode: options.peerMode }),
  });
  let upload: ReturnType<typeof createUploadComposition> | undefined;
  if (options.controlledUpload) {
    const { service, multipartMaxBodyBytes } = options.controlledUpload;
    const acquire = await createExpensiveOperationAdmission(service.scratchRoot);
    upload = createUploadComposition({
      origin: options.origin,
      csrf: identity.csrf,
      peerMode: options.peerMode ?? 'direct',
      service: { ...service, pool: options.locks },
      multipartMaxBodyBytes,
      acquireAdmission: (_userId, _peer, signal) => acquire(signal),
    });
  }
  const documentFileCompositions: Array<{
    router: ReturnType<typeof createFileOrderComposition>['router'];
    stopAndDrain: (timeoutMs: number) => Promise<boolean>;
  }> = [];
  if (options.controlledDraft) {
    documentFileCompositions.push(
      createDraftComposition({
        origin: options.origin,
        csrf: identity.csrf,
        peerMode: options.peerMode ?? 'direct',
        pool: options.locks,
        admit: options.controlledDraft.admit,
      }),
    );
  }
  if (options.controlledDocumentFiles) {
    const peerMode = options.peerMode ?? 'direct';
    const { storage, streamTimeoutMs, maxConcurrentStreams, admitMutation } =
      options.controlledDocumentFiles;
    documentFileCompositions.push(
      createFileOrderComposition({
        origin: options.origin,
        csrf: identity.csrf,
        peerMode,
        pool: options.locks,
        admit: admitMutation,
      }),
      createFileRemovalComposition({
        origin: options.origin,
        csrf: identity.csrf,
        peerMode,
        pool: options.locks,
        admit: admitMutation,
      }),
      createFileContentComposition({
        origin: options.origin,
        csrf: identity.csrf,
        peerMode,
        pool: options.locks,
        storage,
        timeoutMs: streamTimeoutMs,
        ...(maxConcurrentStreams === undefined ? {} : { maxConcurrentStreams }),
      }),
    );
  }
  // Track the existing identity database readiness probe through the same shutdown deadline.
  const readiness = createReadLifecycle(async () => {});
  const app = createApp(
    () =>
      readiness.run(async () => {
        await configuration.checkReady();
        await options.database.query('SELECT 1');
      }),
    identity.router,
    configuration.router,
    configuration.adminRouter,
    upload?.router,
    documentFileCompositions.map((entry) => entry.router),
  );

  return {
    app,
    async stopAndDrain(timeoutMs: number) {
      if (!Number.isInteger(timeoutMs) || timeoutMs < 0 || timeoutMs > 120000)
        throw new Error('Invalid shutdown budget');
      // Close admission to every component before awaiting any drain result.
      const results = await Promise.allSettled([
        readiness.stopAndDrain(timeoutMs),
        configuration.stopAndDrain(timeoutMs),
        identity.stopAndDrain(timeoutMs),
        ...(upload ? [upload.stopAndDrain(timeoutMs)] : []),
        ...documentFileCompositions.map((entry) => entry.stopAndDrain(timeoutMs)),
      ]);
      return results.every((result) => result.status === 'fulfilled' && result.value);
    },
  };
}
