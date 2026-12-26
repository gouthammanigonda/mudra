import { ApiError, isRecord } from '../ApiError';
import { readData, requestMultipart } from '../apiClient';

const uuidv4Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const revisionPattern = /^(0|[1-9][0-9]{0,19})$/;
const decimalPattern = /^-?\d+(?:\.\d+)?$/;
const maxPdfBytes = 25_000_000;
const maxPdfPages = 50;

export interface UploadedPageBox {
  readonly x: string;
  readonly y: string;
  readonly width: string;
  readonly height: string;
}

export interface UploadedPage {
  readonly id: string;
  readonly fileId: string;
  readonly sourcePageIndex: number;
  readonly mediaBox: UploadedPageBox;
  readonly cropBox: UploadedPageBox;
  readonly rotation: number;
  readonly userUnit: string;
}

export interface UploadedFile {
  readonly id: string;
  readonly filename: string;
  readonly position: number;
  readonly byteSize: number;
  readonly pages: readonly UploadedPage[];
}

export interface UploadDocumentResult {
  readonly documentId: string;
  readonly revision: string;
  readonly duplicateWarning: boolean;
  readonly file: UploadedFile;
}

export type UploadProgressHandler = (percent: number | undefined) => void;

type BaseUploadInput = {
  file: File;
  allowDuplicate: boolean;
  csrfToken: string;
  idempotencyKey: string;
  signal?: AbortSignal;
  onProgress?: UploadProgressHandler;
};

export type InitialUploadInput = BaseUploadInput;

export type AdditionalUploadInput = BaseUploadInput & {
  documentId: string;
  expectedRevision: string;
};

function invalidResponse(): never {
  throw new ApiError('INVALID_API_RESPONSE');
}

function isValidFilename(name: string): boolean {
  if (name.length < 1 || [...name].length > 255) return false;
  return ![...name].some((char) => {
    const code = char.codePointAt(0)!;
    return (
      code < 32 ||
      code === 127 ||
      code === 0xfffd ||
      (code >= 0xd800 && code <= 0xdfff) ||
      char === '/' ||
      char === '\\'
    );
  });
}

function assertUuid(value: unknown): string {
  if (typeof value !== 'string' || !uuidv4Pattern.test(value)) invalidResponse();
  return value;
}

function assertRevision(value: unknown, allowZero = false): string {
  if (
    typeof value !== 'string' ||
    !revisionPattern.test(value) ||
    (!allowZero && value === '0') ||
    BigInt(value) > 18_446_744_073_709_551_615n
  ) {
    invalidResponse();
  }
  return value;
}

function decodeBox(value: unknown): UploadedPageBox {
  if (!isRecord(value)) invalidResponse();
  const { x, y, width, height } = value;
  if (
    typeof x !== 'string' ||
    !decimalPattern.test(x) ||
    typeof y !== 'string' ||
    !decimalPattern.test(y) ||
    typeof width !== 'string' ||
    !decimalPattern.test(width) ||
    typeof height !== 'string' ||
    !decimalPattern.test(height)
  ) {
    invalidResponse();
  }
  return Object.freeze({ x, y, width, height });
}

function decodeUploadResult(body: unknown): UploadDocumentResult {
  const data = readData(body);
  if (!isRecord(data) || !isRecord(data.file)) invalidResponse();
  const documentId = assertUuid(data.documentId);
  const revision = assertRevision(data.revision);
  if (typeof data.duplicateWarning !== 'boolean') invalidResponse();

  const rawFile = data.file;
  const fileId = assertUuid(rawFile.id);
  if (typeof rawFile.filename !== 'string' || !isValidFilename(rawFile.filename)) {
    invalidResponse();
  }
  if (
    typeof rawFile.position !== 'number' ||
    !Number.isSafeInteger(rawFile.position) ||
    rawFile.position < 0
  ) {
    invalidResponse();
  }
  if (
    typeof rawFile.byteSize !== 'number' ||
    !Number.isSafeInteger(rawFile.byteSize) ||
    rawFile.byteSize < 1 ||
    rawFile.byteSize > maxPdfBytes
  ) {
    invalidResponse();
  }
  if (
    !Array.isArray(rawFile.pages) ||
    rawFile.pages.length < 1 ||
    rawFile.pages.length > maxPdfPages
  ) {
    invalidResponse();
  }

  const pages: UploadedPage[] = rawFile.pages.map((item, index) => {
    if (!isRecord(item)) invalidResponse();
    const id = assertUuid(item.id);
    if (item.fileId !== fileId) invalidResponse();
    if (item.sourcePageIndex !== index) invalidResponse();
    if (
      typeof item.rotation !== 'number' ||
      !Number.isInteger(item.rotation) ||
      ![0, 90, 180, 270].includes(item.rotation)
    ) {
      invalidResponse();
    }
    if (typeof item.userUnit !== 'string' || !decimalPattern.test(item.userUnit)) {
      invalidResponse();
    }
    return Object.freeze({
      id,
      fileId,
      sourcePageIndex: index,
      mediaBox: decodeBox(item.mediaBox),
      cropBox: decodeBox(item.cropBox),
      rotation: item.rotation,
      userUnit: item.userUnit,
    });
  });

  return Object.freeze({
    documentId,
    revision,
    duplicateWarning: data.duplicateWarning,
    file: Object.freeze({
      id: fileId,
      filename: rawFile.filename,
      position: rawFile.position,
      byteSize: rawFile.byteSize,
      pages: Object.freeze(pages),
    }),
  });
}

function buildUploadFormData(
  file: File,
  allowDuplicate: boolean,
  expectedRevision?: string,
): FormData {
  if (!isValidFilename(file.name)) {
    throw new ApiError('INVALID_REQUEST');
  }
  if (file.size < 1 || file.size > maxPdfBytes) {
    throw new ApiError('UPLOAD_TOO_LARGE');
  }
  if (file.type && file.type.toLowerCase() !== 'application/pdf') {
    throw new ApiError('UNSUPPORTED_MEDIA');
  }
  // Respect server Busboy limits: strictly allowDuplicate, optional expectedRevision, and file.
  const formData = new FormData();
  formData.append('allowDuplicate', allowDuplicate ? 'true' : 'false');
  if (expectedRevision !== undefined) {
    assertRevision(expectedRevision);
    formData.append('expectedRevision', expectedRevision);
  }
  const pdfFile =
    file.type.toLowerCase() === 'application/pdf'
      ? file
      : new File([file], file.name, { type: 'application/pdf' });
  formData.append('file', pdfFile, pdfFile.name);
  return formData;
}

export function createUploadIdempotencyKey(): string {
  return crypto.randomUUID();
}

export function createDocumentUpload(input: InitialUploadInput): Promise<UploadDocumentResult> {
  const formData = buildUploadFormData(input.file, input.allowDuplicate);
  return requestMultipart(
    '/api/v1/documents/uploads',
    {
      formData,
      csrf: { kind: 'session', token: input.csrfToken },
      idempotencyKey: input.idempotencyKey,
      ...(input.signal ? { signal: input.signal } : {}),
      ...(input.onProgress ? { onProgress: input.onProgress } : {}),
    },
    decodeUploadResult,
  );
}

export function addDocumentFileUpload(input: AdditionalUploadInput): Promise<UploadDocumentResult> {
  if (!uuidv4Pattern.test(input.documentId)) {
    throw new ApiError('INVALID_API_PATH');
  }
  const formData = buildUploadFormData(input.file, input.allowDuplicate, input.expectedRevision);
  return requestMultipart(
    `/api/v1/documents/${input.documentId}/uploads`,
    {
      formData,
      csrf: { kind: 'session', token: input.csrfToken },
      idempotencyKey: input.idempotencyKey,
      ...(input.signal ? { signal: input.signal } : {}),
      ...(input.onProgress ? { onProgress: input.onProgress } : {}),
    },
    decodeUploadResult,
  );
}

/** Map server error codes to safe user-facing messages without exposing raw text. */
export function mapUploadErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Upload could not be completed. Try again.';
  switch (error.code) {
    case 'INVALID_PDF':
      return 'This file could not be accepted as a valid PDF.';
    case 'UNSAFE_PDF':
      return 'This PDF contains unsupported active content.';
    case 'UPLOAD_TOO_LARGE':
      return 'This upload exceeds the permitted byte limit.';
    case 'UNSUPPORTED_MEDIA':
      return 'Only uncompressed PDF files are supported.';
    case 'VALIDATION_FAILED':
      return 'Document file or page limit exceeded.';
    case 'REVISION_CONFLICT':
      return 'This draft changed. Refresh before retrying.';
    case 'IDEMPOTENCY_CONFLICT':
      return 'This upload attempt cannot be reused. Remove and add the file again.';
    case 'INVALID_STATE':
      return 'Confirm duplicate handling or check draft status before uploading.';
    case 'AUTHENTICATION_REQUIRED':
      return 'Sign in again to upload documents.';
    case 'CSRF_INVALID':
    case 'INVALID_CSRF_PROOF':
    case 'INVALID_ORIGIN':
      return 'Upload authorization failed. Refresh and try again.';
    case 'FORBIDDEN':
      return 'Verify your email before uploading documents.';
    case 'RESOURCE_UNAVAILABLE':
      return 'Upload service is unavailable for this request.';
    case 'TEMPORARY_UNAVAILABLE':
      return 'Upload is temporarily unavailable. Try again.';
    case 'NETWORK_ERROR':
      return 'Network error during upload. Check your connection and retry.';
    default:
      return 'Upload could not be completed. Try again.';
  }
}
