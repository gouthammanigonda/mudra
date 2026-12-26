import { ApiError, isRecord } from './ApiError';

type CsrfProof = { kind: 'bootstrap' } | { kind: 'session'; token: string };
type RequestOptions = { signal?: AbortSignal } & (
  | { method?: 'GET'; csrf?: CsrfProof; json?: never }
  | { method: 'POST' | 'PATCH' | 'PUT' | 'DELETE'; csrf: CsrfProof; json?: unknown }
);

export type MultipartRequestOptions = {
  formData: FormData;
  csrf: CsrfProof;
  idempotencyKey: string;
  signal?: AbortSignal;
  onProgress?: (percent: number | undefined) => void;
};

export type BinaryRequestOptions = {
  accept: string;
  expectedMediaType: string;
  maxBytes: number;
  signal?: AbortSignal;
};

function requestPath(path: string): string {
  // Only approved API namespaces and literal path segments can reach transport.
  if (!/^\/api\/(auth|v1)(\/[A-Za-z0-9_-]+)+$/.test(path)) {
    throw new ApiError('INVALID_API_PATH');
  }
  return path;
}

function csrfHeader(proof: CsrfProof): string {
  if (proof.kind === 'bootstrap') return 'bootstrap';
  if (!/^[A-Za-z0-9_-]{43}$/.test(proof.token)) {
    throw new ApiError('INVALID_CSRF_PROOF');
  }
  return proof.token;
}

function idempotencyHeader(key: string): string {
  if (
    key.length < 16 ||
    key.length > 128 ||
    [...key].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
  ) {
    throw new ApiError('INVALID_IDEMPOTENCY_KEY');
  }
  return key;
}

function responseError(status: number, body: unknown): ApiError {
  const error = isRecord(body) && isRecord(body.error) ? body.error : {};
  const code =
    typeof error.code === 'string' && /^[A-Z][A-Z0-9_]{0,63}$/.test(error.code)
      ? error.code
      : 'HTTP_ERROR';
  const requestId =
    typeof error.requestId === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(error.requestId)
      ? error.requestId
      : null;
  const currentRevision =
    typeof error.currentRevision === 'string' &&
    /^(0|[1-9][0-9]{0,19})$/.test(error.currentRevision)
      ? error.currentRevision
      : null;
  return new ApiError(code, status, requestId, currentRevision);
}

function parseJsonBody(contentType: string | null, rawText: string): unknown {
  if (contentType?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
    return undefined;
  }
  try {
    return JSON.parse(rawText) as unknown;
  } catch {
    return undefined;
  }
}

export function readData(body: unknown): unknown {
  if (!isRecord(body) || !Object.hasOwn(body, 'data')) {
    throw new ApiError('INVALID_API_RESPONSE');
  }
  return body.data;
}

/** Feature decoders validate the actual response contract, not just a TypeScript cast. */
export async function requestJson<T>(
  path: string,
  options: RequestOptions,
  decode: (body: unknown) => T,
): Promise<T> {
  const url = requestPath(path);
  const method = options.method ?? 'GET';
  const headers = new Headers({ Accept: 'application/json' });
  if (method !== 'GET' && !options.csrf) {
    throw new ApiError('INVALID_CSRF_PROOF');
  }
  if (options.csrf) headers.set('X-Mudra-CSRF', csrfHeader(options.csrf));

  const body = options.json === undefined ? undefined : JSON.stringify(options.json);
  if (body !== undefined) headers.set('Content-Type', 'application/json');

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      ...(body === undefined ? {} : { body }),
      signal: options.signal ?? null,
      credentials: 'same-origin',
      mode: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError('NETWORK_ERROR');
  }

  let payload: unknown;
  try {
    if (
      response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ===
      'application/json'
    ) {
      payload = await response.json();
    }
  } catch (error) {
    if (options.signal?.aborted) throw error;
  }

  if (!response.ok) throw responseError(response.status, payload);
  if (payload === undefined) throw new ApiError('INVALID_API_RESPONSE', response.status);
  return decode(payload);
}

/** Narrow XHR adapter for same-origin multipart uploads requiring real byte progress. */
export function requestMultipart<T>(
  path: string,
  options: MultipartRequestOptions,
  decode: (body: unknown) => T,
): Promise<T> {
  const url = requestPath(path);
  const csrf = csrfHeader(options.csrf);
  const key = idempotencyHeader(options.idempotencyKey);
  if (options.signal?.aborted) {
    return Promise.reject(new DOMException('Upload aborted.', 'AbortError'));
  }

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;

    const cleanup = () => {
      options.signal?.removeEventListener('abort', onAbort);
    };
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };
    const onAbort = () => {
      xhr.abort();
      fail(new DOMException('Upload aborted.', 'AbortError'));
    };

    xhr.open('POST', url, true);
    xhr.responseType = 'text';
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('X-Mudra-CSRF', csrf);
    xhr.setRequestHeader('Idempotency-Key', key);

    xhr.upload.addEventListener('progress', (event) => {
      if (!options.onProgress || settled) return;
      if (event.lengthComputable && event.total > 0) {
        options.onProgress(
          Math.min(100, Math.max(0, Math.round((event.loaded / event.total) * 100))),
        );
      } else {
        options.onProgress(undefined);
      }
    });

    xhr.addEventListener('load', () => {
      if (settled) return;
      settled = true;
      cleanup();
      const payload = parseJsonBody(xhr.getResponseHeader('content-type'), xhr.responseText ?? '');
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(responseError(xhr.status, payload));
        return;
      }
      if (payload === undefined) {
        reject(new ApiError('INVALID_API_RESPONSE', xhr.status));
        return;
      }
      try {
        resolve(decode(payload));
      } catch (error) {
        reject(error);
      }
    });

    xhr.addEventListener('error', () => fail(new ApiError('NETWORK_ERROR')));
    xhr.addEventListener('timeout', () => fail(new ApiError('NETWORK_ERROR')));
    xhr.addEventListener('abort', () => fail(new DOMException('Upload aborted.', 'AbortError')));

    options.signal?.addEventListener('abort', onAbort, { once: true });
    xhr.send(options.formData);
  });
}

const maxErrorBodyBytes = 16_384;

async function cancelBody(response: Response): Promise<void> {
  await response.body?.cancel().catch(() => undefined);
}

async function readBoundedBytes(
  response: Response,
  maxBytes: number,
  expectedLength: number | null,
  signal?: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer());
    signal?.throwIfAborted();
    if (buffer.byteLength < 1 || buffer.byteLength > maxBytes) {
      throw new ApiError('UPLOAD_TOO_LARGE', response.status);
    }
    if (expectedLength !== null && buffer.byteLength !== expectedLength) {
      throw new ApiError('INVALID_API_RESPONSE', response.status);
    }
    return buffer;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      if (signal?.aborted) {
        await reader.cancel().catch(() => undefined);
        signal.throwIfAborted();
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      if (value.byteLength > maxBytes - total) {
        await reader.cancel().catch(() => undefined);
        throw new ApiError('UPLOAD_TOO_LARGE', response.status);
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  signal?.throwIfAborted();
  if (total < 1 || (expectedLength !== null && total !== expectedLength)) {
    throw new ApiError('INVALID_API_RESPONSE', response.status);
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

async function readBoundedErrorPayload(response: Response, signal?: AbortSignal): Promise<unknown> {
  const mediaType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (mediaType !== 'application/json') {
    await cancelBody(response);
    return undefined;
  }
  const lengthHeader = response.headers.get('content-length');
  if (
    lengthHeader !== null &&
    (!/^\d+$/.test(lengthHeader) || Number(lengthHeader) > maxErrorBodyBytes)
  ) {
    await cancelBody(response);
    return undefined;
  }
  try {
    const bytes = await readBoundedBytes(response, maxErrorBodyBytes, null, signal);
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch (error) {
    if (signal?.aborted) throw error;
    return undefined;
  }
}

/** Narrow whole-file same-origin GET transport with strict media-type and byte bounds. */
export async function requestBinary(
  path: string,
  options: BinaryRequestOptions,
): Promise<Uint8Array<ArrayBuffer>> {
  const url = requestPath(path);
  if (!Number.isSafeInteger(options.maxBytes) || options.maxBytes < 1) {
    throw new ApiError('INVALID_REQUEST');
  }
  if (options.signal?.aborted) {
    throw new DOMException('Request aborted.', 'AbortError');
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: new Headers({ Accept: options.accept }),
      signal: options.signal ?? null,
      credentials: 'same-origin',
      mode: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError('NETWORK_ERROR');
  }

  if (!response.ok) {
    const payload = await readBoundedErrorPayload(response, options.signal);
    throw responseError(response.status, payload);
  }

  // Whole-file-first transport (PDF-READ-01): cancel body and reject partial 206 or unexpected status.
  if (response.status !== 200) {
    await cancelBody(response);
    throw new ApiError('INVALID_API_RESPONSE', response.status);
  }
  const mediaType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (mediaType !== options.expectedMediaType.toLowerCase()) {
    await cancelBody(response);
    throw new ApiError('INVALID_API_RESPONSE', response.status);
  }
  const lengthHeader = response.headers.get('content-length');
  let expectedLength: number | null = null;
  if (lengthHeader !== null) {
    if (!/^\d+$/.test(lengthHeader)) {
      await cancelBody(response);
      throw new ApiError('INVALID_API_RESPONSE', response.status);
    }
    expectedLength = Number(lengthHeader);
    if (!Number.isSafeInteger(expectedLength) || expectedLength < 1) {
      await cancelBody(response);
      throw new ApiError('INVALID_API_RESPONSE', response.status);
    }
    if (expectedLength > options.maxBytes) {
      await cancelBody(response);
      throw new ApiError('UPLOAD_TOO_LARGE', response.status);
    }
  }
  return readBoundedBytes(response, options.maxBytes, expectedLength, options.signal);
}
