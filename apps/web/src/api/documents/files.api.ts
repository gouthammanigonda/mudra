import { ApiError, isRecord } from '../ApiError';
import { readData, requestJson } from '../apiClient';
import {
  assertRevision,
  assertUtcInstant,
  assertUuid,
  invalidResponse,
  isUuidV4,
  isValidRevision,
} from './validators';

const maxFilesPerDocument = 10;

export interface ReorderDocumentFilesInput {
  documentId: string;
  expectedRevision: string;
  fileIds: readonly string[];
  csrfToken: string;
  signal?: AbortSignal;
}

export interface ReorderDocumentFilesResult {
  readonly revision: string;
  readonly updatedAt: string;
  readonly fileIds: readonly string[];
}

export interface RemoveDocumentFileInput {
  documentId: string;
  fileId: string;
  expectedRevision: string;
  confirmFieldRemoval: boolean;
  csrfToken: string;
  signal?: AbortSignal;
}

export interface RemoveDocumentFileResult {
  readonly revision: string;
  readonly updatedAt: string;
}

function assertUniqueUuidList(fileIds: readonly string[]): void {
  if (fileIds.length > maxFilesPerDocument || fileIds.some((id) => !isUuidV4(id))) {
    throw new ApiError('INVALID_REQUEST');
  }
  if (new Set(fileIds).size !== fileIds.length) {
    throw new ApiError('INVALID_REQUEST');
  }
}

function decodeReorderResult(
  body: unknown,
  requestedFileIds: readonly string[],
): ReorderDocumentFilesResult {
  const data = readData(body);
  if (!isRecord(data)) invalidResponse();
  const revision = assertRevision(data.revision, true);
  const updatedAt = assertUtcInstant(data.updatedAt);
  if (!Array.isArray(data.fileIds) || data.fileIds.length > maxFilesPerDocument) {
    invalidResponse();
  }
  const fileIds = data.fileIds.map((id) => assertUuid(id));
  const unique = new Set(fileIds);
  // Server must confirm the exact same set of stable file IDs we requested.
  if (
    unique.size !== fileIds.length ||
    fileIds.length !== requestedFileIds.length ||
    requestedFileIds.some((id) => !unique.has(id))
  ) {
    invalidResponse();
  }
  return Object.freeze({
    revision,
    updatedAt,
    fileIds: Object.freeze(fileIds),
  });
}

function decodeRemovalResult(body: unknown): RemoveDocumentFileResult {
  const data = readData(body);
  if (!isRecord(data)) invalidResponse();
  const revision = assertRevision(data.revision, true);
  const updatedAt = assertUtcInstant(data.updatedAt);
  return Object.freeze({ revision, updatedAt });
}

/** PUT /api/v1/documents/:id/files/order (BE-A1-HTTP v0.1, merged in PR #206). */
export function reorderDocumentFiles(
  input: ReorderDocumentFilesInput,
): Promise<ReorderDocumentFilesResult> {
  if (!isUuidV4(input.documentId)) {
    throw new ApiError('INVALID_API_PATH');
  }
  if (!isValidRevision(input.expectedRevision, true)) {
    throw new ApiError('INVALID_REQUEST');
  }
  assertUniqueUuidList(input.fileIds);
  const requested = [...input.fileIds];
  return requestJson(
    `/api/v1/documents/${input.documentId}/files/order`,
    {
      method: 'PUT',
      csrf: { kind: 'session', token: input.csrfToken },
      json: {
        expectedRevision: input.expectedRevision,
        fileIds: requested,
      },
      ...(input.signal ? { signal: input.signal } : {}),
    },
    (body) => decodeReorderResult(body, requested),
  );
}

/** DELETE /api/v1/documents/:id/files/:fileId (contract per open PR #207). */
export function removeDocumentFile(
  input: RemoveDocumentFileInput,
): Promise<RemoveDocumentFileResult> {
  if (!isUuidV4(input.documentId) || !isUuidV4(input.fileId)) {
    throw new ApiError('INVALID_API_PATH');
  }
  if (
    !isValidRevision(input.expectedRevision, true) ||
    typeof input.confirmFieldRemoval !== 'boolean'
  ) {
    throw new ApiError('INVALID_REQUEST');
  }
  return requestJson(
    `/api/v1/documents/${input.documentId}/files/${input.fileId}`,
    {
      method: 'DELETE',
      csrf: { kind: 'session', token: input.csrfToken },
      json: {
        expectedRevision: input.expectedRevision,
        confirmFieldRemoval: input.confirmFieldRemoval,
      },
      ...(input.signal ? { signal: input.signal } : {}),
    },
    decodeRemovalResult,
  );
}

export function mapFileOrderErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'File order could not be saved. Try again.';
  switch (error.code) {
    case 'REVISION_CONFLICT':
      return 'This draft changed. Refresh before reordering files.';
    case 'INVALID_STATE':
      return 'Files cannot be reordered in the current draft state.';
    case 'VALIDATION_FAILED':
      return 'The file list no longer matches the server draft. Refresh and try again.';
    case 'AUTHENTICATION_REQUIRED':
      return 'Sign in again to reorder files.';
    case 'CSRF_INVALID':
    case 'INVALID_CSRF_PROOF':
    case 'INVALID_ORIGIN':
      return 'Reorder authorization failed. Refresh and try again.';
    case 'FORBIDDEN':
      return 'Verify your email before reordering files.';
    case 'RESOURCE_UNAVAILABLE':
      return 'File reorder service is unavailable for this draft.';
    case 'RATE_LIMIT':
      return 'Too many requests. Wait briefly and try again.';
    case 'TEMPORARY_UNAVAILABLE':
      return 'File reorder is temporarily unavailable. Try again.';
    case 'NETWORK_ERROR':
      return 'Network error while saving file order. Check your connection and retry.';
    default:
      return 'File order could not be saved. Try again.';
  }
}

export function mapFileRemovalErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'File could not be removed. Try again.';
  switch (error.code) {
    case 'REVISION_CONFLICT':
      return 'This draft changed. Refresh before removing files.';
    case 'INVALID_STATE':
      return 'This file cannot be removed. Drafts must keep at least one PDF.';
    case 'AUTHENTICATION_REQUIRED':
      return 'Sign in again to remove files.';
    case 'CSRF_INVALID':
    case 'INVALID_CSRF_PROOF':
    case 'INVALID_ORIGIN':
      return 'Removal authorization failed. Refresh and try again.';
    case 'FORBIDDEN':
      return 'Verify your email before removing files.';
    case 'RESOURCE_UNAVAILABLE':
      return 'File removal service is unavailable for this draft.';
    case 'RATE_LIMIT':
      return 'Too many requests. Wait briefly and try again.';
    case 'TEMPORARY_UNAVAILABLE':
      return 'File removal is temporarily unavailable. Try again.';
    case 'NETWORK_ERROR':
      return 'Network error while removing file. Check your connection and retry.';
    default:
      return 'File could not be removed. Try again.';
  }
}
