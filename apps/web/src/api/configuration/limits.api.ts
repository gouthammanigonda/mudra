import { ApiError, isRecord } from '../ApiError';
import { requestJson } from '../apiClient';

export interface RuntimeLimits {
  maxPdfBytesPerRequest: number;
  maxPdfFilesPerRequest: number;
  maxPdfPagesPerRequest: number;
  maxRecipientsPerRequest: number;
  maxUploadedMarkBytes: number;
}

export interface RuntimeLimitsSnapshot {
  revision: string;
  limits: Readonly<RuntimeLimits>;
}

function invalidResponse(): never {
  throw new ApiError('INVALID_API_RESPONSE');
}

function exactRecord(value: unknown, keys: string[]): Record<string, unknown> {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== keys.length ||
    !keys.every((key) => Object.hasOwn(value, key))
  ) {
    invalidResponse();
  }
  return value;
}

// DOC-029 wire ceilings validate responses; these are not fallback product limits.
function positiveInteger(value: unknown, ceiling: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > ceiling) {
    invalidResponse();
  }
  return value;
}

function decodeLimits(body: unknown): Readonly<RuntimeLimitsSnapshot> {
  const envelope = exactRecord(body, ['data']);
  const data = exactRecord(envelope.data, ['revision', 'limits']);
  const revision = data.revision;
  if (
    typeof revision !== 'string' ||
    !/^[1-9][0-9]{0,19}$/.test(revision) ||
    BigInt(revision) > 18_446_744_073_709_551_615n
  ) {
    invalidResponse();
  }
  const raw = exactRecord(data.limits, [
    'maxPdfBytesPerRequest',
    'maxPdfFilesPerRequest',
    'maxPdfPagesPerRequest',
    'maxRecipientsPerRequest',
    'maxUploadedMarkBytes',
  ]);
  const limits = {
    maxPdfBytesPerRequest: positiveInteger(raw.maxPdfBytesPerRequest, 25_000_000),
    maxPdfFilesPerRequest: positiveInteger(raw.maxPdfFilesPerRequest, 10),
    maxPdfPagesPerRequest: positiveInteger(raw.maxPdfPagesPerRequest, 50),
    maxRecipientsPerRequest: positiveInteger(raw.maxRecipientsPerRequest, 10),
    maxUploadedMarkBytes: positiveInteger(raw.maxUploadedMarkBytes, 2_000_000),
  };
  if (limits.maxPdfFilesPerRequest > limits.maxPdfPagesPerRequest) invalidResponse();
  return Object.freeze({ revision, limits: Object.freeze(limits) });
}

export function getRuntimeLimits(signal: AbortSignal): Promise<Readonly<RuntimeLimitsSnapshot>> {
  return requestJson('/api/v1/config/limits', { signal }, decodeLimits);
}
