import { ApiError } from '../ApiError';
import { requestBinary } from '../apiClient';
import { isUuidV4 } from './validators';

const defaultMaxPdfBytes = 25_000_000;

export interface DocumentFileContentInput {
  documentId: string;
  fileId: string;
  maxBytes?: number;
  signal?: AbortSignal;
}

/** GET /api/v1/documents/:id/files/:fileId/content (PDF-READ-01 whole-file-first transport). */
export async function getDocumentFileContent(
  input: DocumentFileContentInput,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!isUuidV4(input.documentId) || !isUuidV4(input.fileId)) {
    throw new ApiError('INVALID_API_PATH');
  }
  const maxBytes = input.maxBytes ?? defaultMaxPdfBytes;
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > defaultMaxPdfBytes) {
    throw new ApiError('INVALID_REQUEST');
  }
  const bytes = await requestBinary(
    `/api/v1/documents/${input.documentId}/files/${input.fileId}/content`,
    {
      accept: 'application/pdf, application/json;q=0.9',
      expectedMediaType: 'application/pdf',
      maxBytes,
      ...(input.signal ? { signal: input.signal } : {}),
    },
  );
  if (bytes.byteLength < 5 || new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') {
    throw new ApiError('INVALID_API_RESPONSE', 200);
  }
  return bytes;
}

export function mapFileContentErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'PDF preview could not be loaded. Try again.';
  switch (error.code) {
    case 'AUTHENTICATION_REQUIRED':
      return 'Sign in again to preview this PDF.';
    case 'FORBIDDEN':
      return 'Verify your email before previewing this PDF.';
    case 'INVALID_ORIGIN':
      return 'Preview request was rejected. Refresh and try again.';
    case 'RESOURCE_UNAVAILABLE':
      return 'This PDF is no longer available in the draft.';
    case 'UPLOAD_TOO_LARGE':
      return 'This PDF exceeds the permitted preview size limit.';
    case 'TEMPORARY_UNAVAILABLE':
      return 'PDF preview is temporarily unavailable. Try again.';
    case 'NETWORK_ERROR':
      return 'Network error while loading PDF preview. Check your connection and retry.';
    default:
      return 'PDF preview could not be loaded. Try again.';
  }
}
