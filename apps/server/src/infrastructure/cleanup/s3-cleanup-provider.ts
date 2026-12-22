import {
  DeleteObjectCommand,
  ListMultipartUploadsCommand,
  ListObjectVersionsCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { createHash, timingSafeEqual } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { z } from 'zod';
import {
  verifyObjectIdentity,
  type ObjectIdentity,
} from '../../domains/documents/private-object.js';
import type { CleanupProvider } from './object-settlement.js';

const uuidV4Schema = z.uuidv4();
const defaultMaxPages = 100;
const defaultMaxEntriesScanned = 10_000;
const defaultMaxTargetsPerRemoval = 1_000;
const maxTimerMs = 2_147_483_647;

export type S3PrincipalCredentials = Readonly<{
  accessKeyId: string;
  secretAccessKey: string;
}>;

export type S3CleanupProviderSettings = Readonly<{
  endpoint: string;
  region: string;
  bucket: string;
  cleanup: S3PrincipalCredentials;
  verification: S3PrincipalCredentials;
  /** Optional access key IDs that must never be reused (writer, recovery ledger). */
  forbiddenAccessKeyIds?: readonly string[];
  requestTimeoutMs: number;
  operationTimeoutMs: number;
  maxPages?: number;
  maxEntriesScanned?: number;
  maxTargetsPerRemoval?: number;
}>;

/**
 * Upstream observation confirming ordinary PUT writers are settled/fenced.
 * Repeated checks stop further work on fence loss, not proof of permanent write fencing.
 */
export type WriteSettlementOracle = (
  object: ObjectIdentity,
  attemptId: string,
  signal: AbortSignal,
) => Promise<'settled' | 'unknown'>;

type TargetVersion = Readonly<{
  versionId: string;
  kind: 'version' | 'delete-marker';
}>;

type Bounds = Readonly<{
  maxPages: number;
  maxEntriesScanned: number;
  maxTargetsPerRemoval: number;
  requestTimeoutMs: number;
  operationTimeoutMs: number;
}>;

type ManagedSignal = Readonly<{
  signal: AbortSignal;
  dispose(): void;
}>;

type OperationBudget = Readonly<{
  signal: AbortSignal;
  run<T>(
    operation: (signal: AbortSignal) => Promise<T>,
  ): Promise<{ ok: true; value: T } | { ok: false }>;
  dispose(): void;
}>;

function isValidTimeout(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= maxTimerMs;
}

function isValidPositiveBound(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 1;
}

function sameSecret(left: string, right: string): boolean {
  const leftDigest = createHash('sha256').update(left, 'utf8').digest();
  const rightDigest = createHash('sha256').update(right, 'utf8').digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

function validateCredentials(label: string, credentials: S3PrincipalCredentials): void {
  if (
    !credentials ||
    typeof credentials.accessKeyId !== 'string' ||
    credentials.accessKeyId.trim().length === 0 ||
    typeof credentials.secretAccessKey !== 'string' ||
    credentials.secretAccessKey.trim().length === 0
  ) {
    throw new RangeError(`Invalid ${label} cleanup credentials`);
  }
}

function validateSettings(settings: S3CleanupProviderSettings): Bounds {
  const url = new URL(settings.endpoint);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    !settings.region ||
    settings.region.trim().length === 0 ||
    !settings.bucket ||
    settings.bucket.trim().length === 0
  ) {
    throw new RangeError('Invalid S3 cleanup endpoint settings');
  }
  validateCredentials('cleanup', settings.cleanup);
  validateCredentials('verification', settings.verification);
  if (
    settings.cleanup.accessKeyId === settings.verification.accessKeyId ||
    sameSecret(settings.cleanup.secretAccessKey, settings.verification.secretAccessKey)
  ) {
    throw new RangeError('Cleanup and verification principals must be distinct');
  }
  if (settings.forbiddenAccessKeyIds) {
    for (const forbidden of settings.forbiddenAccessKeyIds) {
      if (
        typeof forbidden === 'string' &&
        (forbidden === settings.cleanup.accessKeyId ||
          forbidden === settings.verification.accessKeyId)
      ) {
        throw new RangeError('Cleanup or verification principal reuses a forbidden key');
      }
    }
  }
  if (
    !isValidTimeout(settings.requestTimeoutMs) ||
    !isValidTimeout(settings.operationTimeoutMs) ||
    settings.requestTimeoutMs > settings.operationTimeoutMs
  ) {
    throw new RangeError('Invalid S3 cleanup timeout bounds');
  }
  const maxPages = settings.maxPages ?? defaultMaxPages;
  const maxEntriesScanned = settings.maxEntriesScanned ?? defaultMaxEntriesScanned;
  const maxTargetsPerRemoval = settings.maxTargetsPerRemoval ?? defaultMaxTargetsPerRemoval;
  if (
    !isValidPositiveBound(maxPages) ||
    !isValidPositiveBound(maxEntriesScanned) ||
    !isValidPositiveBound(maxTargetsPerRemoval)
  ) {
    throw new RangeError('Invalid S3 cleanup pagination bounds');
  }
  return Object.freeze({
    maxPages,
    maxEntriesScanned,
    maxTargetsPerRemoval,
    requestTimeoutMs: settings.requestTimeoutMs,
    operationTimeoutMs: settings.operationTimeoutMs,
  });
}

function createClient(
  endpoint: string,
  region: string,
  credentials: S3PrincipalCredentials,
): S3Client {
  return new S3Client({
    endpoint,
    region,
    forcePathStyle: true,
    credentials: {
      accessKeyId: credentials.accessKeyId,
      secretAccessKey: credentials.secretAccessKey,
    },
    maxAttempts: 1,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    logger: { trace() {}, debug() {}, info() {}, warn() {}, error() {} },
  });
}

function createTimeoutSignal(parent: AbortSignal, timeoutMs: number): ManagedSignal {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort(parent.reason);
  if (parent.aborted) {
    controller.abort(parent.reason);
  } else {
    parent.addEventListener('abort', onParentAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();
  return {
    signal: controller.signal,
    dispose() {
      clearTimeout(timer);
      parent.removeEventListener('abort', onParentAbort);
    },
  };
}

function createOperationBudget(callerSignal: AbortSignal, bounds: Bounds): OperationBudget {
  const deadlineAt = performance.now() + bounds.operationTimeoutMs;
  const overall = createTimeoutSignal(callerSignal, bounds.operationTimeoutMs);
  return {
    signal: overall.signal,
    async run<T>(
      operation: (signal: AbortSignal) => Promise<T>,
    ): Promise<{ ok: true; value: T } | { ok: false }> {
      const startedAt = performance.now();
      const remainingMs = Math.floor(deadlineAt - startedAt);
      if (overall.signal.aborted || remainingMs <= 0) return { ok: false };
      const requestBudgetMs = Math.min(bounds.requestTimeoutMs, remainingMs);
      const requestDeadlineAt = startedAt + requestBudgetMs;
      const request = createTimeoutSignal(overall.signal, requestBudgetMs);
      let onAbort: (() => void) | undefined;
      try {
        // Race against abort so callbacks/clients that ignore cancellation cannot hang.
        const abortPromise = new Promise<{ ok: false }>((resolve) => {
          onAbort = () => resolve({ ok: false });
          request.signal.addEventListener('abort', onAbort, { once: true });
        });
        // Attach handlers directly so late rejections after timeout never leak unhandled.
        const workPromise = Promise.resolve()
          .then(() => operation(request.signal))
          .then(
            (value) => ({ ok: true as const, value }),
            () => ({ ok: false as const }),
          );
        const outcome = await Promise.race([workPromise, abortPromise]);
        // Recheck monotonic elapsed time even if timer callbacks have been delayed.
        const finishedAt = performance.now();
        if (
          !outcome.ok ||
          request.signal.aborted ||
          overall.signal.aborted ||
          finishedAt >= requestDeadlineAt ||
          finishedAt >= deadlineAt
        ) {
          return { ok: false };
        }
        return outcome;
      } finally {
        if (onAbort) request.signal.removeEventListener('abort', onAbort);
        request.dispose();
      }
    },
    dispose() {
      overall.dispose();
    },
  };
}

function verifyOriginalRequest(identity: ObjectIdentity, attemptId: string): ObjectIdentity | null {
  try {
    if (!uuidV4Schema.safeParse(attemptId).success) return null;
    const verified = verifyObjectIdentity(identity);
    // BFR-02 cleanup scope is strictly original PDF objects.
    if (verified.kind !== 'ORIGINAL') return null;
    return verified;
  } catch {
    return null;
  }
}

function markerToken(keyMarker: string | undefined, secondaryMarker: string | undefined): string {
  return JSON.stringify([keyMarker ?? null, secondaryMarker ?? null]);
}

function validateNextMarkerPair(
  prefix: string,
  previousKeyMarker: string | undefined,
  maxKeyOnPage: string | undefined,
  allowedSecondaryMarkers: ReadonlySet<string>,
  nextKeyMarker: unknown,
  nextSecondaryMarker: unknown,
  seenMarkers: Set<string>,
): { keyMarker: string; secondaryMarker: string } | null {
  if (typeof nextKeyMarker !== 'string' || nextKeyMarker.length === 0) return null;
  if (typeof nextSecondaryMarker !== 'string' || nextSecondaryMarker.length === 0) return null;
  if (!nextKeyMarker.startsWith(prefix)) return null;
  if (previousKeyMarker !== undefined && nextKeyMarker < previousKeyMarker) return null;
  // Require exact boundary key and a returned secondary ID (no ordering assumption on opaque IDs).
  if (maxKeyOnPage === undefined || nextKeyMarker !== maxKeyOnPage) return null;
  if (!allowedSecondaryMarkers.has(nextSecondaryMarker)) return null;
  const token = markerToken(nextKeyMarker, nextSecondaryMarker);
  if (seenMarkers.has(token)) return null;
  seenMarkers.add(token);
  return { keyMarker: nextKeyMarker, secondaryMarker: nextSecondaryMarker };
}

function validateHttpOk(response: unknown): boolean {
  const status = (response as { $metadata?: { httpStatusCode?: unknown } } | null)?.$metadata
    ?.httpStatusCode;
  return status === 200;
}

function validateDeleteOk(response: unknown): boolean {
  const status = (response as { $metadata?: { httpStatusCode?: unknown } } | null)?.$metadata
    ?.httpStatusCode;
  return status === 200 || status === 204;
}

/**
 * Isolated S3-compatible CleanupProvider with separate cleanup and verification clients.
 * Unmounted until provider capability, IAM separation and write fencing are verified.
 */
export function createS3CleanupProvider(
  settings: S3CleanupProviderSettings,
  confirmWriteSettlement: WriteSettlementOracle,
): CleanupProvider & { close(): void } {
  if (typeof confirmWriteSettlement !== 'function') {
    throw new TypeError('Authoritative write-settlement oracle is required');
  }
  const bounds = validateSettings(settings);
  const bucket = settings.bucket;
  const cleanupClient = createClient(settings.endpoint, settings.region, settings.cleanup);
  const verificationClient = createClient(
    settings.endpoint,
    settings.region,
    settings.verification,
  );

  async function checkOracle(
    object: ObjectIdentity,
    attemptId: string,
    budget: OperationBudget,
  ): Promise<boolean> {
    const result = await budget.run((requestSignal) =>
      confirmWriteSettlement(object, attemptId, requestSignal),
    );
    return result.ok && result.value === 'settled';
  }

  async function enumerateVersions(
    object: ObjectIdentity,
    attemptId: string,
    budget: OperationBudget,
    stopOnFirstMatch: boolean,
  ): Promise<{ kind: 'complete'; targets: TargetVersion[] } | { kind: 'unknown' }> {
    const key = object.key;
    const targets: TargetVersion[] = [];
    const seenTargets = new Set<string>();
    const seenMarkers = new Set<string>([markerToken(undefined, undefined)]);
    let keyMarker: string | undefined;
    let versionIdMarker: string | undefined;
    let scanned = 0;

    for (let page = 0; page < bounds.maxPages; page++) {
      // Recheck settlement authority before each enumeration page.
      if (!(await checkOracle(object, attemptId, budget))) return { kind: 'unknown' };
      const outcome = await budget.run((requestSignal) =>
        verificationClient.send(
          new ListObjectVersionsCommand({
            Bucket: bucket,
            Prefix: key,
            ...(keyMarker === undefined ? {} : { KeyMarker: keyMarker }),
            ...(versionIdMarker === undefined ? {} : { VersionIdMarker: versionIdMarker }),
          }),
          { abortSignal: requestSignal },
        ),
      );
      if (!outcome.ok) return { kind: 'unknown' };
      const response = outcome.value;
      if (!validateHttpOk(response)) return { kind: 'unknown' };
      if (typeof response.IsTruncated !== 'boolean') return { kind: 'unknown' };
      if (response.Versions !== undefined && !Array.isArray(response.Versions)) {
        return { kind: 'unknown' };
      }
      if (response.DeleteMarkers !== undefined && !Array.isArray(response.DeleteMarkers)) {
        return { kind: 'unknown' };
      }

      const lists: ReadonlyArray<{ kind: TargetVersion['kind']; entries: readonly unknown[] }> = [
        { kind: 'version', entries: response.Versions ?? [] },
        { kind: 'delete-marker', entries: response.DeleteMarkers ?? [] },
      ];
      let entriesOnPage = 0;
      let maxKeyOnPage: string | undefined;
      const versionIdsAtMaxKey = new Set<string>();
      for (const list of lists) {
        for (const entry of list.entries) {
          entriesOnPage += 1;
          scanned += 1;
          if (scanned > bounds.maxEntriesScanned) return { kind: 'unknown' };
          if (!entry || typeof entry !== 'object') return { kind: 'unknown' };
          const record = entry as { Key?: unknown; VersionId?: unknown };
          if (typeof record.Key !== 'string' || !record.Key.startsWith(key)) {
            return { kind: 'unknown' };
          }
          if (keyMarker !== undefined && record.Key < keyMarker) {
            return { kind: 'unknown' };
          }
          if (maxKeyOnPage === undefined || record.Key > maxKeyOnPage) {
            maxKeyOnPage = record.Key;
            versionIdsAtMaxKey.clear();
          }
          if (
            record.Key === maxKeyOnPage &&
            typeof record.VersionId === 'string' &&
            record.VersionId.length > 0
          ) {
            versionIdsAtMaxKey.add(record.VersionId);
          }
          // Preserve prefix-similar siblings and out-of-scope objects untouched.
          if (record.Key !== key) continue;
          if (typeof record.VersionId !== 'string' || record.VersionId.length === 0) {
            return { kind: 'unknown' };
          }
          const targetKey = JSON.stringify([record.Key, record.VersionId]);
          if (seenTargets.has(targetKey)) return { kind: 'unknown' };
          seenTargets.add(targetKey);
          targets.push({ versionId: record.VersionId, kind: list.kind });
          if (targets.length > bounds.maxTargetsPerRemoval) return { kind: 'unknown' };
        }
      }

      if (!response.IsTruncated) {
        if (response.NextKeyMarker !== undefined || response.NextVersionIdMarker !== undefined) {
          return { kind: 'unknown' };
        }
        return { kind: 'complete', targets };
      }
      // A truncated page with zero entries cannot prove pagination progress.
      if (entriesOnPage === 0) return { kind: 'unknown' };
      const next = validateNextMarkerPair(
        key,
        keyMarker,
        maxKeyOnPage,
        versionIdsAtMaxKey,
        response.NextKeyMarker,
        response.NextVersionIdMarker,
        seenMarkers,
      );
      if (!next) return { kind: 'unknown' };
      // Only short-circuit verify() after the current page passes marker validation.
      if (stopOnFirstMatch && targets.length > 0) {
        return { kind: 'complete', targets };
      }
      keyMarker = next.keyMarker;
      versionIdMarker = next.secondaryMarker;
    }
    return { kind: 'unknown' };
  }

  async function hasActiveMultipartUpload(
    object: ObjectIdentity,
    attemptId: string,
    budget: OperationBudget,
  ): Promise<'none' | 'unknown'> {
    const key = object.key;
    const seenMarkers = new Set<string>([markerToken(undefined, undefined)]);
    let keyMarker: string | undefined;
    let uploadIdMarker: string | undefined;
    let scanned = 0;

    for (let page = 0; page < bounds.maxPages; page++) {
      if (!(await checkOracle(object, attemptId, budget))) return 'unknown';
      const outcome = await budget.run((requestSignal) =>
        verificationClient.send(
          new ListMultipartUploadsCommand({
            Bucket: bucket,
            Prefix: key,
            ...(keyMarker === undefined ? {} : { KeyMarker: keyMarker }),
            ...(uploadIdMarker === undefined ? {} : { UploadIdMarker: uploadIdMarker }),
          }),
          { abortSignal: requestSignal },
        ),
      );
      if (!outcome.ok) return 'unknown';
      const response = outcome.value;
      if (!validateHttpOk(response)) return 'unknown';
      if (typeof response.IsTruncated !== 'boolean') return 'unknown';
      if (response.Uploads !== undefined && !Array.isArray(response.Uploads)) return 'unknown';

      let entriesOnPage = 0;
      let maxKeyOnPage: string | undefined;
      let lastUploadId: string | undefined;
      for (const entry of response.Uploads ?? []) {
        entriesOnPage += 1;
        scanned += 1;
        if (scanned > bounds.maxEntriesScanned) return 'unknown';
        if (!entry || typeof entry !== 'object') return 'unknown';
        const upload = entry as { Key?: unknown; UploadId?: unknown };
        if (typeof upload.Key !== 'string' || !upload.Key.startsWith(key)) return 'unknown';
        if (keyMarker !== undefined && upload.Key < keyMarker) return 'unknown';
        if (maxKeyOnPage !== undefined && upload.Key < maxKeyOnPage) return 'unknown';
        maxKeyOnPage = upload.Key;
        lastUploadId =
          typeof upload.UploadId === 'string' && upload.UploadId.length > 0
            ? upload.UploadId
            : undefined;
        if (upload.Key !== key) continue;
        if (lastUploadId === undefined) return 'unknown';
        return 'unknown';
      }

      if (!response.IsTruncated) {
        if (response.NextKeyMarker !== undefined || response.NextUploadIdMarker !== undefined) {
          return 'unknown';
        }
        return 'none';
      }
      if (entriesOnPage === 0) return 'unknown';
      const allowedUploadIds =
        lastUploadId === undefined ? new Set<string>() : new Set([lastUploadId]);
      const next = validateNextMarkerPair(
        key,
        keyMarker,
        maxKeyOnPage,
        allowedUploadIds,
        response.NextKeyMarker,
        response.NextUploadIdMarker,
        seenMarkers,
      );
      if (!next) return 'unknown';
      keyMarker = next.keyMarker;
      uploadIdMarker = next.secondaryMarker;
    }
    return 'unknown';
  }

  return {
    async writes(identity, attemptId, callerSignal) {
      const object = verifyOriginalRequest(identity, attemptId);
      if (!object) return 'unknown';
      const budget = createOperationBudget(callerSignal, bounds);
      try {
        // Check oracle before each multipart page and after enumeration completes.
        if ((await hasActiveMultipartUpload(object, attemptId, budget)) !== 'none') {
          return 'unknown';
        }
        if (!(await checkOracle(object, attemptId, budget))) return 'unknown';
        return 'settled';
      } finally {
        budget.dispose();
      }
    },

    async remove(identity, attemptId, callerSignal) {
      const object = verifyOriginalRequest(identity, attemptId);
      if (!object) return 'unknown';
      const budget = createOperationBudget(callerSignal, bounds);
      try {
        // Two-phase: finish all ListObjectVersions pages before issuing any delete.
        const listed = await enumerateVersions(object, attemptId, budget, false);
        if (listed.kind !== 'complete') return 'unknown';
        // Recheck settlement authority after enumeration and before every delete.
        for (const target of listed.targets) {
          if (!(await checkOracle(object, attemptId, budget))) return 'unknown';
          const outcome = await budget.run((requestSignal) =>
            cleanupClient.send(
              new DeleteObjectCommand({
                Bucket: bucket,
                Key: object.key,
                VersionId: target.versionId,
              }),
              { abortSignal: requestSignal },
            ),
          );
          if (!outcome.ok || !validateDeleteOk(outcome.value)) return 'unknown';
        }
        if (!(await checkOracle(object, attemptId, budget))) return 'unknown';
        return 'acknowledged';
      } finally {
        budget.dispose();
      }
    },

    async verify(identity, attemptId, callerSignal) {
      const object = verifyOriginalRequest(identity, attemptId);
      if (!object) return 'unknown';
      const budget = createOperationBudget(callerSignal, bounds);
      try {
        // Always require authoritative ListObjectVersions; never treat HEAD 404 as absence.
        const listed = await enumerateVersions(object, attemptId, budget, true);
        if (listed.kind !== 'complete') return 'unknown';
        if (listed.targets.length > 0) return 'present';
        // Recheck settlement authority before reporting final absence.
        if (!(await checkOracle(object, attemptId, budget))) return 'unknown';
        return 'absent-all-versions';
      } finally {
        budget.dispose();
      }
    },

    close() {
      cleanupClient.destroy();
      verificationClient.destroy();
    },
  };
}
