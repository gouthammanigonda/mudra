import { ApiError, isRecord } from './ApiError';

type CsrfProof = { kind: 'bootstrap' } | { kind: 'session'; token: string };
type RequestOptions = { signal?: AbortSignal } & (
  | { method?: 'GET'; csrf?: CsrfProof; json?: never }
  | { method: 'POST' | 'PATCH' | 'PUT' | 'DELETE'; csrf: CsrfProof; json?: unknown }
);

function requestPath(path: string): string {
  // Only approved API namespaces and literal path segments can reach fetch.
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
  return new ApiError(code, status, requestId);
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
