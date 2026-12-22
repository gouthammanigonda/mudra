import {
  DeleteObjectCommand,
  ListMultipartUploadsCommand,
  ListObjectVersionsCommand,
} from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { newObjectIdentity } from '../../domains/documents/private-object.js';
import { createSettlementWorker, type SettlementStore } from './object-settlement.js';

const { createdClients } = vi.hoisted(() => ({
  createdClients: [] as Array<{
    config: { credentials: { accessKeyId: string; secretAccessKey: string } };
    send: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  }>,
}));

vi.mock('@aws-sdk/client-s3', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@aws-sdk/client-s3')>();
  return {
    ...actual,
    S3Client: class {
      config: { credentials: { accessKeyId: string; secretAccessKey: string } };
      send = vi.fn();
      destroy = vi.fn();
      constructor(config: { credentials: { accessKeyId: string; secretAccessKey: string } }) {
        this.config = config;
        createdClients.push(this);
      }
    },
  };
});

import {
  createS3CleanupProvider,
  type S3CleanupProviderSettings,
  type WriteSettlementOracle,
} from './s3-cleanup-provider.js';

function baseSettings(
  overrides: Partial<S3CleanupProviderSettings> = {},
): S3CleanupProviderSettings {
  return {
    endpoint: 'https://storage.example.invalid',
    region: 'auto',
    bucket: 'synthetic-bucket',
    cleanup: { accessKeyId: 'cleanup-key', secretAccessKey: 'cleanup-secret' },
    verification: { accessKeyId: 'verify-key', secretAccessKey: 'verify-secret' },
    forbiddenAccessKeyIds: ['writer-key', 'ledger-key'],
    requestTimeoutMs: 200,
    operationTimeoutMs: 500,
    maxPages: 5,
    maxEntriesScanned: 20,
    maxTargetsPerRemoval: 10,
    ...overrides,
  };
}

function okResponse(body: Record<string, unknown>, status = 200) {
  return { $metadata: { httpStatusCode: status }, ...body };
}

function cleanupClient() {
  return [...createdClients]
    .reverse()
    .find((client) => client.config.credentials.accessKeyId === 'cleanup-key')!;
}

function verifyClient() {
  return [...createdClients]
    .reverse()
    .find((client) => client.config.credentials.accessKeyId === 'verify-key')!;
}

describe('isolated S3 CleanupProvider', () => {
  let provider: ReturnType<typeof createS3CleanupProvider> | undefined;
  let oracle: ReturnType<typeof vi.fn<WriteSettlementOracle>>;
  const attemptId = randomUUID();
  const object = newObjectIdentity('ORIGINAL');
  const signal = () => new AbortController().signal;

  beforeEach(() => {
    createdClients.length = 0;
    oracle = vi.fn<WriteSettlementOracle>(async () => 'settled');
    provider = undefined;
  });

  afterEach(() => {
    provider?.close();
    vi.restoreAllMocks();
  });

  test('REV-BFR02-02: enforces distinct cleanup, verification and forbidden principals', () => {
    expect(() =>
      createS3CleanupProvider(
        baseSettings({
          cleanup: { accessKeyId: 'same', secretAccessKey: 'secret-a' },
          verification: { accessKeyId: 'same', secretAccessKey: 'secret-b' },
        }),
        oracle,
      ),
    ).toThrow(/distinct/i);

    expect(() =>
      createS3CleanupProvider(
        baseSettings({
          cleanup: { accessKeyId: 'cleanup-key', secretAccessKey: 'shared-secret' },
          verification: { accessKeyId: 'verify-key', secretAccessKey: 'shared-secret' },
        }),
        oracle,
      ),
    ).toThrow(/distinct/i);

    for (const keyId of ['writer-key', 'ledger-key']) {
      expect(() =>
        createS3CleanupProvider(
          baseSettings({
            cleanup: { accessKeyId: keyId, secretAccessKey: 'cleanup-secret' },
          }),
          oracle,
        ),
      ).toThrow(/forbidden/i);
      expect(() =>
        createS3CleanupProvider(
          baseSettings({
            verification: { accessKeyId: keyId, secretAccessKey: 'verify-secret' },
          }),
          oracle,
        ),
      ).toThrow(/forbidden/i);
    }
    expect(() =>
      createS3CleanupProvider(baseSettings({ endpoint: 'http://storage.example.invalid' }), oracle),
    ).toThrow();
    expect(() =>
      createS3CleanupProvider(
        baseSettings({ requestTimeoutMs: 600, operationTimeoutMs: 500 }),
        oracle,
      ),
    ).toThrow();
    expect(() =>
      createS3CleanupProvider(baseSettings(), undefined as unknown as WriteSettlementOracle),
    ).toThrow();
  });

  test('REV-BFR02-02: uses verification client for listing and cleanup client only for deletes', async () => {
    provider = createS3CleanupProvider(baseSettings(), oracle);
    verifyClient().send.mockResolvedValueOnce(okResponse({ IsTruncated: false, Uploads: [] }));
    expect(await provider.writes(object, attemptId, signal())).toBe('settled');
    expect(cleanupClient().send).not.toHaveBeenCalled();

    verifyClient().send.mockResolvedValueOnce(
      okResponse({
        IsTruncated: false,
        Versions: [{ Key: object.key, VersionId: 'v1' }],
      }),
    );
    cleanupClient().send.mockResolvedValueOnce(okResponse({}, 204));
    expect(await provider.remove(object, attemptId, signal())).toBe('acknowledged');
    expect(cleanupClient().send).toHaveBeenCalledTimes(1);
    expect(cleanupClient().send.mock.calls[0]![0]).toBeInstanceOf(DeleteObjectCommand);
    expect(verifyClient().send.mock.calls[1]![0]).toBeInstanceOf(ListObjectVersionsCommand);

    verifyClient().send.mockResolvedValueOnce(
      okResponse({ IsTruncated: false, Versions: [], DeleteMarkers: [] }),
    );
    expect(await provider.verify(object, attemptId, signal())).toBe('absent-all-versions');
    expect(cleanupClient().send).toHaveBeenCalledTimes(1);
  });

  test('REV-BFR02-01 & REV-BFR02-09: empty multipart list alone never settles writes and fence loss aborts', async () => {
    provider = createS3CleanupProvider(baseSettings(), oracle);
    oracle.mockResolvedValueOnce('unknown');
    expect(await provider.writes(object, attemptId, signal())).toBe('unknown');
    expect(verifyClient().send).not.toHaveBeenCalled();

    // Oracle flips to unknown after multipart enumeration completes (write-fence lost).
    oracle.mockResolvedValueOnce('settled').mockResolvedValueOnce('unknown');
    verifyClient().send.mockResolvedValueOnce(okResponse({ IsTruncated: false, Uploads: [] }));
    expect(await provider.writes(object, attemptId, signal())).toBe('unknown');
    expect(oracle).toHaveBeenCalledTimes(3);

    // Active multipart upload for exact key blocks settlement; sibling key does not.
    verifyClient().send.mockResolvedValueOnce(
      okResponse({
        IsTruncated: false,
        Uploads: [{ Key: `${object.key}-sibling`, UploadId: 'u-sib' }],
      }),
    );
    expect(await provider.writes(object, attemptId, signal())).toBe('settled');

    verifyClient().send.mockResolvedValueOnce(
      okResponse({
        IsTruncated: false,
        Uploads: [{ Key: object.key, UploadId: 'u-live' }],
      }),
    );
    expect(await provider.writes(object, attemptId, signal())).toBe('unknown');
  });

  test('REV-BFR02-09: fence loss during enumeration, between deletions and during final verification stops work', async () => {
    provider = createS3CleanupProvider(baseSettings(), oracle);

    // 1. Fence lost during remove() enumeration stops before page 2 and issues zero deletes.
    oracle.mockResolvedValueOnce('settled').mockResolvedValueOnce('unknown');
    verifyClient().send.mockResolvedValueOnce(
      okResponse({
        IsTruncated: true,
        NextKeyMarker: object.key,
        NextVersionIdMarker: 'v1',
        Versions: [{ Key: object.key, VersionId: 'v1' }],
      }),
    );
    expect(await provider.remove(object, attemptId, signal())).toBe('unknown');
    expect(verifyClient().send).toHaveBeenCalledTimes(1);
    expect(cleanupClient().send).not.toHaveBeenCalled();

    // 2. Fence lost after enumeration completes, before delete #1.
    oracle.mockResolvedValueOnce('settled').mockResolvedValueOnce('unknown');
    verifyClient().send.mockResolvedValueOnce(
      okResponse({
        IsTruncated: false,
        Versions: [{ Key: object.key, VersionId: 'v1' }],
      }),
    );
    expect(await provider.remove(object, attemptId, signal())).toBe('unknown');
    expect(cleanupClient().send).not.toHaveBeenCalled();

    // 3. Fence lost between delete #1 and delete #2 stops before delete #2.
    oracle
      .mockResolvedValueOnce('settled') // before enum
      .mockResolvedValueOnce('settled') // before delete #1
      .mockResolvedValueOnce('unknown'); // before delete #2
    verifyClient().send.mockResolvedValueOnce(
      okResponse({
        IsTruncated: false,
        Versions: [
          { Key: object.key, VersionId: 'v1' },
          { Key: object.key, VersionId: 'v2' },
        ],
      }),
    );
    cleanupClient().send.mockResolvedValueOnce(okResponse({}, 204));
    expect(await provider.remove(object, attemptId, signal())).toBe('unknown');
    expect(cleanupClient().send).toHaveBeenCalledTimes(1);

    // 4. Fence lost during verify() multi-page enumeration returns unknown.
    oracle.mockResolvedValueOnce('settled').mockResolvedValueOnce('unknown');
    verifyClient().send.mockResolvedValueOnce(
      okResponse({
        IsTruncated: true,
        NextKeyMarker: `${object.key}-sibling`,
        NextVersionIdMarker: 'sib-1',
        Versions: [{ Key: `${object.key}-sibling`, VersionId: 'sib-1' }],
      }),
    );
    expect(await provider.verify(object, attemptId, signal())).toBe('unknown');

    // 5. Fence lost after verify() final empty page never reports absent-all-versions.
    oracle.mockResolvedValueOnce('settled').mockResolvedValueOnce('unknown');
    verifyClient().send.mockResolvedValueOnce(
      okResponse({ IsTruncated: false, Versions: [], DeleteMarkers: [] }),
    );
    expect(await provider.verify(object, attemptId, signal())).toBe('unknown');
  });

  test('REV-BFR02-01: late ordinary PUT keeps settlement worker pending', async () => {
    provider = createS3CleanupProvider(baseSettings(), oracle);
    const intent = {
      kind: 'account-deletion' as const,
      accountId: randomUUID(),
      intentId: randomUUID(),
      preparedAt: '2026-12-22T00:00:00.000Z',
    };
    const claim = { jobId: randomUUID(), owner: 'w1', fence: '1' };
    const attempt = { attemptId, objectId: object.id, intent };
    const snapshot = {
      binding: structuredClone(attempt),
      claim: { ...claim },
      leaseActive: true,
      key: object.key,
      kind: 'ORIGINAL' as const,
      state: 'VERIFIED' as const,
      due: true,
      files: 0,
      reservations: 0,
      attempts: 0,
      marks: 0,
      finals: 0,
      inventoryComplete: true,
      writesClosed: true,
    };
    const recordAbsence = vi.fn(async () => true);
    const store: SettlementStore = {
      async locked(_attempt, _claim, work) {
        return work(snapshot, {
          async markDeleting() {
            snapshot.state = 'DELETING' as typeof snapshot.state;
            return true;
          },
          recordAbsence,
        });
      },
    };
    // Empty multipart uploads everywhere, but a late ordinary PUT appears after delete.
    verifyClient().send.mockImplementation(async (command) => {
      if (command instanceof ListMultipartUploadsCommand) {
        return okResponse({ IsTruncated: false, Uploads: [] });
      }
      if (command instanceof ListObjectVersionsCommand) {
        if (cleanupClient().send.mock.calls.length === 0) {
          return okResponse({
            IsTruncated: false,
            Versions: [{ Key: object.key, VersionId: 'v1' }],
          });
        }
        return okResponse({
          IsTruncated: false,
          Versions: [{ Key: object.key, VersionId: 'v-late-put' }],
        });
      }
      throw new Error('Unexpected command');
    });
    cleanupClient().send.mockResolvedValueOnce(okResponse({}, 204));

    const worker = createSettlementWorker(
      {
        async readDurableAccountIntent() {
          return intent;
        },
      },
      store,
      provider,
    );
    expect(await worker(attempt, claim, signal())).toBe('pending');
    expect(recordAbsence).not.toHaveBeenCalled();
  });

  test('REV-BFR02-03: enumerates all pages before issuing any delete and preserves siblings', async () => {
    provider = createS3CleanupProvider(baseSettings(), oracle);
    const order: string[] = [];
    verifyClient().send.mockImplementation(async (command) => {
      expect(command).toBeInstanceOf(ListObjectVersionsCommand);
      const page = command.input.KeyMarker ? 2 : 1;
      order.push(`list-${page}`);
      if (page === 1) {
        return okResponse({
          IsTruncated: true,
          NextKeyMarker: object.key,
          NextVersionIdMarker: 'v2',
          Versions: [
            { Key: object.key, VersionId: 'v1' },
            { Key: object.key, VersionId: 'v2' },
          ],
        });
      }
      return okResponse({
        IsTruncated: false,
        Versions: [{ Key: `${object.key}-sibling`, VersionId: 'sib-1' }],
        DeleteMarkers: [{ Key: object.key, VersionId: 'dm1' }],
      });
    });
    cleanupClient().send.mockImplementation(async (command) => {
      expect(command).toBeInstanceOf(DeleteObjectCommand);
      order.push(`delete-${command.input.VersionId}`);
      expect(command.input.Key).toBe(object.key);
      return okResponse({}, 204);
    });

    expect(await provider.remove(object, attemptId, signal())).toBe('acknowledged');
    expect(order).toEqual(['list-1', 'list-2', 'delete-v1', 'delete-v2', 'delete-dm1']);
  });

  test('REV-BFR02-03: zero exact targets after complete scan returns acknowledged', async () => {
    provider = createS3CleanupProvider(baseSettings(), oracle);
    verifyClient().send.mockResolvedValueOnce(
      okResponse({
        IsTruncated: false,
        Versions: [{ Key: `${object.key}.bak`, VersionId: 'keep' }],
      }),
    );
    expect(await provider.remove(object, attemptId, signal())).toBe('acknowledged');
    expect(cleanupClient().send).not.toHaveBeenCalled();
  });

  test('REV-BFR02-03: rejects incomplete marker pairs, out-of-prefix/regressing markers, empty truncated pages, duplicates and caps', async () => {
    const badResponses = [
      // Missing both markers while truncated
      okResponse({ IsTruncated: true, Versions: [{ Key: object.key, VersionId: 'v1' }] }),
      // Missing NextVersionIdMarker while truncated (incomplete marker pair)
      okResponse({
        IsTruncated: true,
        NextKeyMarker: object.key,
        Versions: [{ Key: object.key, VersionId: 'v1' }],
      }),
      // Out-of-prefix NextKeyMarker
      okResponse({
        IsTruncated: true,
        NextKeyMarker: 'v1/original/other',
        NextVersionIdMarker: 'v1',
        Versions: [{ Key: object.key, VersionId: 'v1' }],
      }),
      // Truncated empty page (non-progressing)
      okResponse({
        IsTruncated: true,
        NextKeyMarker: object.key,
        NextVersionIdMarker: 'v1',
        Versions: [],
      }),
      // Inconsistent markers when IsTruncated is false
      okResponse({
        IsTruncated: false,
        NextKeyMarker: object.key,
        Versions: [],
      }),
      // NextKeyMarker regresses behind an entry on the same page
      okResponse({
        IsTruncated: true,
        NextKeyMarker: object.key,
        NextVersionIdMarker: 'sib-1',
        Versions: [{ Key: `${object.key}-sibling`, VersionId: 'sib-1' }],
      }),
      // Non-boolean IsTruncated
      okResponse({ Versions: [] }),
      // Malformed Versions container
      okResponse({ IsTruncated: false, Versions: 'bad' }),
      // Out-of-prefix key
      okResponse({ IsTruncated: false, Versions: [{ Key: 'v1/original/other', VersionId: 'v1' }] }),
      // Missing VersionId on exact match
      okResponse({ IsTruncated: false, Versions: [{ Key: object.key }] }),
      // Empty VersionId on delete marker
      okResponse({ IsTruncated: false, DeleteMarkers: [{ Key: object.key, VersionId: '' }] }),
    ];
    provider = createS3CleanupProvider(baseSettings(), oracle);
    for (const response of badResponses) {
      verifyClient().send.mockResolvedValueOnce(response);
      expect(await provider.remove(object, attemptId, signal())).toBe('unknown');
      verifyClient().send.mockResolvedValueOnce(response);
      expect(await provider.verify(object, attemptId, signal())).toBe('unknown');
    }

    // Repeated continuation markers fail closed.
    verifyClient()
      .send.mockResolvedValueOnce(
        okResponse({
          IsTruncated: true,
          NextKeyMarker: `${object.key}-sibling`,
          NextVersionIdMarker: 'm1',
          Versions: [{ Key: `${object.key}-sibling`, VersionId: 'm1' }],
        }),
      )
      .mockResolvedValueOnce(
        okResponse({
          IsTruncated: true,
          NextKeyMarker: `${object.key}-sibling`,
          NextVersionIdMarker: 'm1',
          Versions: [{ Key: `${object.key}-sibling`, VersionId: 'm1' }],
        }),
      );
    expect(await provider.verify(object, attemptId, signal())).toBe('unknown');

    // Duplicate (Key, VersionId) across pages fails closed during remove().
    verifyClient()
      .send.mockResolvedValueOnce(
        okResponse({
          IsTruncated: true,
          NextKeyMarker: object.key,
          NextVersionIdMarker: 'v1',
          Versions: [{ Key: object.key, VersionId: 'v1' }],
        }),
      )
      .mockResolvedValueOnce(
        okResponse({
          IsTruncated: false,
          Versions: [{ Key: object.key, VersionId: 'v1' }],
        }),
      );
    expect(await provider.remove(object, attemptId, signal())).toBe('unknown');
    expect(cleanupClient().send).not.toHaveBeenCalled();

    // Missing NextUploadIdMarker on truncated multipart listing fails closed.
    verifyClient().send.mockResolvedValueOnce(
      okResponse({
        IsTruncated: true,
        NextKeyMarker: `${object.key}-sibling`,
        Uploads: [{ Key: `${object.key}-sibling`, UploadId: 'u1' }],
      }),
    );
    expect(await provider.writes(object, attemptId, signal())).toBe('unknown');

    // Exceeds maxPages while still truncated.
    for (let i = 0; i < 5; i++) {
      verifyClient().send.mockResolvedValueOnce(
        okResponse({
          IsTruncated: true,
          NextKeyMarker: object.key,
          NextVersionIdMarker: `m${i}`,
          Versions: [{ Key: object.key, VersionId: `m${i}` }],
        }),
      );
    }
    expect(await provider.remove(object, attemptId, signal())).toBe('unknown');

    // Exceeds maxEntriesScanned.
    verifyClient().send.mockResolvedValueOnce(
      okResponse({
        IsTruncated: false,
        Versions: Array.from({ length: 21 }, (_, idx) => ({
          Key: `${object.key}-${idx}`,
          VersionId: `v${idx}`,
        })),
      }),
    );
    expect(await provider.verify(object, attemptId, signal())).toBe('unknown');

    // Exceeds maxTargetsPerRemoval.
    verifyClient().send.mockResolvedValueOnce(
      okResponse({
        IsTruncated: false,
        Versions: Array.from({ length: 11 }, (_, idx) => ({
          Key: object.key,
          VersionId: `v${idx}`,
        })),
      }),
    );
    expect(await provider.remove(object, attemptId, signal())).toBe('unknown');
    expect(cleanupClient().send).not.toHaveBeenCalled();

    // Rejects non-ORIGINAL objects and invalid attempt IDs without calling S3.
    const mark = newObjectIdentity('MARK');
    expect(await provider.remove(mark, attemptId, signal())).toBe('unknown');
    expect(await provider.verify(object, 'not-a-uuid', signal())).toBe('unknown');
    expect(cleanupClient().send).not.toHaveBeenCalled();
  });

  test('REV-BFR02-04: never treats 404, permission denial, unsupported ops or errors as absent', async () => {
    provider = createS3CleanupProvider(baseSettings(), oracle);
    const errors = [
      Object.assign(new Error('NoSuchKey'), { $metadata: { httpStatusCode: 404 } }),
      Object.assign(new Error('AccessDenied'), { $metadata: { httpStatusCode: 403 } }),
      Object.assign(new Error('NotImplemented'), { $metadata: { httpStatusCode: 501 } }),
      Object.assign(new Error('MethodNotAllowed'), { $metadata: { httpStatusCode: 405 } }),
      Object.assign(new Error('InternalError'), { $metadata: { httpStatusCode: 500 } }),
    ];
    for (const error of errors) {
      verifyClient().send.mockRejectedValueOnce(error);
      expect(await provider.verify(object, attemptId, signal())).toBe('unknown');
    }
    // Missing HTTP status code fails closed.
    verifyClient().send.mockResolvedValueOnce({ IsTruncated: false, Versions: [] });
    expect(await provider.verify(object, attemptId, signal())).toBe('unknown');
  });

  test('REV-BFR02-08: non-responsive oracle, late results, caller abort and partial deletion stay bounded', async () => {
    // 1. Oracle that ignores cancellation and never resolves cannot hang the operation.
    const hangingOracle = vi.fn<WriteSettlementOracle>(() => new Promise(() => {}));
    const hangingProvider = createS3CleanupProvider(
      baseSettings({ requestTimeoutMs: 60, operationTimeoutMs: 120 }),
      hangingOracle,
    );
    const startHanging = performance.now();
    expect(await hangingProvider.writes(object, attemptId, signal())).toBe('unknown');
    expect(performance.now() - startHanging).toBeLessThan(250);
    hangingProvider.close();

    // 2. Late oracle resolution after request timeout is rejected; S3 is never called.
    let lateCalls = 0;
    const lateOracle = vi.fn<WriteSettlementOracle>(async () => {
      lateCalls += 1;
      await delay(140);
      return 'settled';
    });
    const lateProvider = createS3CleanupProvider(
      baseSettings({ requestTimeoutMs: 50, operationTimeoutMs: 150 }),
      lateOracle,
    );
    expect(await lateProvider.writes(object, attemptId, signal())).toBe('unknown');
    expect(lateCalls).toBe(1);
    expect(verifyClient().send).not.toHaveBeenCalled();
    // Wait briefly so lateOracle resolves after timeout and verify no S3 call happens.
    await delay(110);
    expect(verifyClient().send).not.toHaveBeenCalled();
    lateProvider.close();

    // 3. Caller cancellation unblocks a hanging oracle immediately.
    const cancelController = new AbortController();
    const cancelProvider = createS3CleanupProvider(
      baseSettings({ requestTimeoutMs: 1000, operationTimeoutMs: 2000 }),
      hangingOracle,
    );
    const cancelStart = performance.now();
    const cancelPromise = cancelProvider.verify(object, attemptId, cancelController.signal);
    setTimeout(() => cancelController.abort(), 30);
    expect(await cancelPromise).toBe('unknown');
    expect(performance.now() - cancelStart).toBeLessThan(250);
    cancelProvider.close();

    // 4. Overall deadline exhausted across multiple pages stops further requests.
    provider = createS3CleanupProvider(
      baseSettings({ requestTimeoutMs: 120, operationTimeoutMs: 150 }),
      oracle,
    );
    let listCalls = 0;
    verifyClient().send.mockImplementation(async () => {
      listCalls += 1;
      await delay(90);
      return okResponse({
        IsTruncated: true,
        NextKeyMarker: `${object.key}-sibling`,
        NextVersionIdMarker: `sib-${listCalls}`,
        Versions: [{ Key: `${object.key}-sibling`, VersionId: `sib-${listCalls}` }],
      });
    });
    expect(await provider.verify(object, attemptId, signal())).toBe('unknown');
    expect(listCalls).toBe(2);

    // 5. Partial deletion stops when delete hangs past deadline, then retries cleanly.
    verifyClient().send.mockImplementationOnce(async () =>
      okResponse({
        IsTruncated: false,
        Versions: [
          { Key: object.key, VersionId: 'v1' },
          { Key: object.key, VersionId: 'v2' },
          { Key: object.key, VersionId: 'v3' },
        ],
      }),
    );
    let deleteCount = 0;
    cleanupClient().send.mockImplementation(async () => {
      deleteCount += 1;
      await delay(200);
      return okResponse({}, 204);
    });
    const deleteStart = performance.now();
    expect(await provider.remove(object, attemptId, signal())).toBe('unknown');
    expect(performance.now() - deleteStart).toBeLessThan(350);
    expect(deleteCount).toBe(1);

    // Subsequent retry enumerates remaining two versions and finishes under a fresh budget.
    verifyClient().send.mockImplementationOnce(async () =>
      okResponse({
        IsTruncated: false,
        Versions: [
          { Key: object.key, VersionId: 'v2' },
          { Key: object.key, VersionId: 'v3' },
        ],
      }),
    );
    cleanupClient().send.mockImplementation(async () => okResponse({}, 204));
    expect(await provider.remove(object, attemptId, signal())).toBe('acknowledged');
    expect(cleanupClient().send).toHaveBeenCalledTimes(3);

    // Aborted caller signal stops before sending any request.
    const controller = new AbortController();
    controller.abort();
    expect(await provider.verify(object, attemptId, controller.signal)).toBe('unknown');
    expect(verifyClient().send).toHaveBeenCalledTimes(4);
  });

  test('REV-BFR02-10: rejects results after monotonic deadline even if timer callback is delayed', async () => {
    let clock = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    const delayedOracle = vi.fn<WriteSettlementOracle>(async () => {
      // Simulate event-loop stall where AbortSignal timer has not fired yet.
      clock += 60;
      return 'settled';
    });
    const requestProvider = createS3CleanupProvider(
      baseSettings({ requestTimeoutMs: 50, operationTimeoutMs: 200 }),
      delayedOracle,
    );
    expect(await requestProvider.writes(object, attemptId, signal())).toBe('unknown');
    expect(verifyClient().send).not.toHaveBeenCalled();
    requestProvider.close();

    // Overall deadline exceeded across multiple calls without any timer firing.
    clock = 2000;
    const stepOracle = vi.fn<WriteSettlementOracle>(async () => {
      clock += 40;
      return 'settled';
    });
    const overallProvider = createS3CleanupProvider(
      baseSettings({ requestTimeoutMs: 100, operationTimeoutMs: 110 }),
      stepOracle,
    );
    verifyClient().send.mockImplementationOnce(async () => {
      clock += 40;
      return okResponse({ IsTruncated: false, Versions: [] });
    });
    // Elapsed: 40 (oracle) + 40 (list) + 40 (post-enum oracle) = 120 >= 110 overall deadline.
    expect(await overallProvider.verify(object, attemptId, signal())).toBe('unknown');
    overallProvider.close();
  });

  test('REV-BFR02-11: rejects forward-skipping markers and supports opaque non-ordered version IDs', async () => {
    provider = createS3CleanupProvider(baseSettings(), oracle);

    // Forward-skipping NextKeyMarker on ListObjectVersions fails closed.
    const skipKeyVersions = okResponse({
      IsTruncated: true,
      NextKeyMarker: `${object.key}-zzz`,
      NextVersionIdMarker: 'v1',
      Versions: [{ Key: object.key, VersionId: 'v1' }],
    });
    verifyClient().send.mockResolvedValueOnce(skipKeyVersions);
    expect(await provider.remove(object, attemptId, signal())).toBe('unknown');
    verifyClient().send.mockResolvedValueOnce(skipKeyVersions);
    expect(await provider.verify(object, attemptId, signal())).toBe('unknown');
    expect(cleanupClient().send).not.toHaveBeenCalled();

    // Forward-skipping NextVersionIdMarker not present on the page fails closed.
    const skipVersionId = okResponse({
      IsTruncated: true,
      NextKeyMarker: object.key,
      NextVersionIdMarker: 'unseen-v99',
      Versions: [
        { Key: object.key, VersionId: 'v1' },
        { Key: object.key, VersionId: 'v2' },
      ],
    });
    verifyClient().send.mockResolvedValueOnce(skipVersionId);
    expect(await provider.remove(object, attemptId, signal())).toBe('unknown');
    verifyClient().send.mockResolvedValueOnce(skipVersionId);
    expect(await provider.verify(object, attemptId, signal())).toBe('unknown');
    expect(cleanupClient().send).not.toHaveBeenCalled();

    // Opaque non-lexicographically-ordered version IDs succeed when marker matches returned page.
    verifyClient()
      .send.mockResolvedValueOnce(
        okResponse({
          IsTruncated: true,
          NextKeyMarker: object.key,
          NextVersionIdMarker: 'aaa-opaque-2',
          Versions: [
            { Key: object.key, VersionId: 'zzz-opaque-1' },
            { Key: object.key, VersionId: 'aaa-opaque-2' },
          ],
        }),
      )
      .mockResolvedValueOnce(
        okResponse({
          IsTruncated: false,
          Versions: [{ Key: object.key, VersionId: 'mmm-opaque-3' }],
        }),
      );
    cleanupClient().send.mockResolvedValue(okResponse({}, 204));
    expect(await provider.remove(object, attemptId, signal())).toBe('acknowledged');
    expect(cleanupClient().send).toHaveBeenCalledTimes(3);

    // Forward-skipping NextKeyMarker on ListMultipartUploads fails closed.
    verifyClient().send.mockResolvedValueOnce(
      okResponse({
        IsTruncated: true,
        NextKeyMarker: `${object.key}-zzz`,
        NextUploadIdMarker: 'sib-u1',
        Uploads: [{ Key: `${object.key}-a`, UploadId: 'sib-u1' }],
      }),
    );
    expect(await provider.writes(object, attemptId, signal())).toBe('unknown');

    // Forward-skipping NextUploadIdMarker (not last returned upload) fails closed.
    verifyClient().send.mockResolvedValueOnce(
      okResponse({
        IsTruncated: true,
        NextKeyMarker: `${object.key}-a`,
        NextUploadIdMarker: 'u1',
        Uploads: [
          { Key: `${object.key}-a`, UploadId: 'u1' },
          { Key: `${object.key}-a`, UploadId: 'u2' },
        ],
      }),
    );
    expect(await provider.writes(object, attemptId, signal())).toBe('unknown');

    // Opaque non-ordered UploadId matching the last returned upload continues cleanly.
    verifyClient()
      .send.mockResolvedValueOnce(
        okResponse({
          IsTruncated: true,
          NextKeyMarker: `${object.key}-a`,
          NextUploadIdMarker: 'aaa-u2',
          Uploads: [
            { Key: `${object.key}-a`, UploadId: 'zzz-u1' },
            { Key: `${object.key}-a`, UploadId: 'aaa-u2' },
          ],
        }),
      )
      .mockResolvedValueOnce(okResponse({ IsTruncated: false, Uploads: [] }));
    expect(await provider.writes(object, attemptId, signal())).toBe('settled');
  });
});
