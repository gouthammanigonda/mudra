import { afterEach, describe, expect, test, vi } from 'vitest';
import { ApiError } from '../ApiError';
import { requestMultipart } from '../apiClient';
import {
  addDocumentFileUpload,
  createDocumentUpload,
  createUploadIdempotencyKey,
  mapUploadErrorMessage,
} from './upload.api';

type Handler = (event?: unknown) => void;

class FakeXhr {
  static instances: FakeXhr[] = [];
  method = '';
  url = '';
  responseType = '';
  status = 0;
  responseText = '';
  headers = new Map<string, string>();
  responseHeaders = new Map<string, string>();
  sentBody: FormData | null = null;
  aborted = false;
  listeners = new Map<string, Handler[]>();
  upload = {
    listeners: new Map<string, Handler[]>(),
    addEventListener: (name: string, fn: Handler) => {
      this.upload.listeners.set(name, [...(this.upload.listeners.get(name) ?? []), fn]);
    },
  };

  constructor() {
    FakeXhr.instances.push(this);
  }

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name: string, value: string) {
    this.headers.set(name, value);
  }

  getResponseHeader(name: string): string | null {
    return this.responseHeaders.get(name.toLowerCase()) ?? null;
  }

  addEventListener(name: string, fn: Handler) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), fn]);
  }

  send(body: FormData) {
    this.sentBody = body;
  }

  abort() {
    this.aborted = true;
    this.emit('abort');
  }

  emit(name: string, event?: unknown) {
    for (const fn of this.listeners.get(name) ?? []) fn(event);
  }

  emitUploadProgress(loaded: number, total: number, lengthComputable = true) {
    for (const fn of this.upload.listeners.get('progress') ?? []) {
      fn({ loaded, total, lengthComputable });
    }
  }

  respondJson(status: number, body: unknown, contentType = 'application/json; charset=utf-8') {
    this.status = status;
    this.responseHeaders.set('content-type', contentType);
    this.responseText = typeof body === 'string' ? body : JSON.stringify(body);
    this.emit('load');
  }
}

const csrfToken = 'a'.repeat(43);
const docId = '11111111-1111-4111-8111-111111111111';
const fileId = '22222222-2222-4222-8222-222222222222';
const pageId = '33333333-3333-4333-8333-333333333333';
const requestId = '44444444-4444-4444-8444-444444444444';

function validResponse(overrides?: Record<string, unknown>) {
  return {
    data: {
      documentId: docId,
      revision: '1',
      duplicateWarning: false,
      file: {
        id: fileId,
        filename: 'agreement.pdf',
        position: 0,
        byteSize: 12,
        pages: [
          {
            id: pageId,
            fileId,
            sourcePageIndex: 0,
            mediaBox: { x: '0', y: '0', width: '612', height: '792' },
            cropBox: { x: '0', y: '0', width: '612', height: '792' },
            rotation: 0,
            userUnit: '1',
          },
        ],
      },
      ...overrides,
    },
  };
}

function pdfFile(name = 'agreement.pdf', type = 'application/pdf', bytes = '%PDF-1.7\ntest') {
  return new File([bytes], name, { type });
}

function installXhr() {
  FakeXhr.instances = [];
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
}

afterEach(() => {
  FakeXhr.instances = [];
  vi.unstubAllGlobals();
});

describe('document upload API contract', () => {
  test('posts initial upload with strict FormData, CSRF, idempotency key and progress', async () => {
    installXhr();
    const progress: Array<number | undefined> = [];
    const idempotencyKey = createUploadIdempotencyKey();

    const promise = createDocumentUpload({
      file: pdfFile('agreement.pdf', ''),
      allowDuplicate: false,
      csrfToken,
      idempotencyKey,
      onProgress: (value) => progress.push(value),
    });

    const xhr = FakeXhr.instances[0]!;
    expect(xhr.method).toBe('POST');
    expect(xhr.url).toBe('/api/v1/documents/uploads');
    expect(xhr.headers.get('Accept')).toBe('application/json');
    expect(xhr.headers.get('X-Mudra-CSRF')).toBe(csrfToken);
    expect(xhr.headers.get('Idempotency-Key')).toBe(idempotencyKey);

    const form = xhr.sentBody!;
    expect([...form.keys()]).toEqual(['allowDuplicate', 'file']);
    expect(form.get('allowDuplicate')).toBe('false');
    expect(form.has('expectedRevision')).toBe(false);
    const uploaded = form.get('file') as File;
    expect(uploaded.name).toBe('agreement.pdf');
    expect(uploaded.type).toBe('application/pdf');

    xhr.emitUploadProgress(5, 10, true);
    xhr.emitUploadProgress(0, 0, false);
    xhr.emitUploadProgress(10, 10, true);
    xhr.respondJson(201, validResponse());

    const result = await promise;
    expect(progress).toEqual([50, undefined, 100]);
    expect(result.documentId).toBe(docId);
    expect(result.revision).toBe('1');
    expect(result.file.pages[0]?.mediaBox.width).toBe('612');
    expect(Object.isFrozen(result)).toBe(true);
  });

  test('posts additional upload with expectedRevision and allowDuplicate true', async () => {
    installXhr();
    const promise = addDocumentFileUpload({
      documentId: docId,
      expectedRevision: '4',
      file: pdfFile('schedule.pdf'),
      allowDuplicate: true,
      csrfToken,
      idempotencyKey: 'idem-key-1234567890',
    });

    const xhr = FakeXhr.instances[0]!;
    expect(xhr.url).toBe(`/api/v1/documents/${docId}/uploads`);
    const form = xhr.sentBody!;
    expect([...form.keys()]).toEqual(['allowDuplicate', 'expectedRevision', 'file']);
    expect(form.get('allowDuplicate')).toBe('true');
    expect(form.get('expectedRevision')).toBe('4');

    xhr.respondJson(201, validResponse({ revision: '5', duplicateWarning: true }));
    const result = await promise;
    expect(result.revision).toBe('5');
    expect(result.duplicateWarning).toBe(true);
  });

  test('rejects invalid inputs before opening network request', async () => {
    installXhr();
    const key = 'idem-key-1234567890';
    expect(() =>
      addDocumentFileUpload({
        documentId: 'not-a-uuid',
        expectedRevision: '1',
        file: pdfFile(),
        allowDuplicate: false,
        csrfToken,
        idempotencyKey: key,
      }),
    ).toThrow(ApiError);
    expect(() =>
      addDocumentFileUpload({
        documentId: docId,
        expectedRevision: '18446744073709551616',
        file: pdfFile(),
        allowDuplicate: false,
        csrfToken,
        idempotencyKey: key,
      }),
    ).toThrow(ApiError);
    expect(() =>
      addDocumentFileUpload({
        documentId: docId,
        expectedRevision: '0',
        file: pdfFile(),
        allowDuplicate: false,
        csrfToken,
        idempotencyKey: key,
      }),
    ).toThrow(ApiError);
    expect(() =>
      createDocumentUpload({
        file: pdfFile('bad/name.pdf'),
        allowDuplicate: false,
        csrfToken,
        idempotencyKey: key,
      }),
    ).toThrow(ApiError);
    expect(() =>
      createDocumentUpload({
        file: pdfFile('note.txt', 'text/plain'),
        allowDuplicate: false,
        csrfToken,
        idempotencyKey: key,
      }),
    ).toThrow(ApiError);
    expect(() =>
      createDocumentUpload({
        file: pdfFile('empty.pdf', 'application/pdf', ''),
        allowDuplicate: false,
        csrfToken,
        idempotencyKey: key,
      }),
    ).toThrow(ApiError);
    expect(FakeXhr.instances).toHaveLength(0);
  });

  test('enforces requestMultipart security preconditions', () => {
    installXhr();
    const formData = new FormData();
    expect(() =>
      requestMultipart(
        'https://evil.invalid/api/v1/documents/uploads',
        { formData, csrf: { kind: 'session', token: csrfToken }, idempotencyKey: 'x'.repeat(20) },
        (x) => x,
      ),
    ).toThrow(ApiError);
    expect(() =>
      requestMultipart(
        '/api/v1/documents/uploads',
        { formData, csrf: { kind: 'session', token: 'short' }, idempotencyKey: 'x'.repeat(20) },
        (x) => x,
      ),
    ).toThrow(ApiError);
    expect(() =>
      requestMultipart(
        '/api/v1/documents/uploads',
        { formData, csrf: { kind: 'session', token: csrfToken }, idempotencyKey: 'short' },
        (x) => x,
      ),
    ).toThrow(ApiError);
    expect(FakeXhr.instances).toHaveLength(0);
  });

  test('maps 409 REVISION_CONFLICT preserving currentRevision without leaking raw message', async () => {
    installXhr();
    const promise = createDocumentUpload({
      file: pdfFile(),
      allowDuplicate: false,
      csrfToken,
      idempotencyKey: 'idem-key-1234567890',
    });

    FakeXhr.instances[0]!.respondJson(409, {
      error: {
        code: 'REVISION_CONFLICT',
        message: 'sensitive database detail',
        requestId,
        currentRevision: '9',
      },
    });

    await expect(promise).rejects.toMatchObject({
      code: 'REVISION_CONFLICT',
      status: 409,
      requestId,
      currentRevision: '9',
      message: 'The request could not be completed.',
    });
  });

  test('handles cancellation, network error and timeout', async () => {
    installXhr();
    const preAborted = new AbortController();
    preAborted.abort();
    await expect(
      createDocumentUpload({
        file: pdfFile(),
        allowDuplicate: false,
        csrfToken,
        idempotencyKey: 'idem-key-1234567890',
        signal: preAborted.signal,
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(FakeXhr.instances).toHaveLength(0);

    const active = new AbortController();
    const abortedPromise = createDocumentUpload({
      file: pdfFile(),
      allowDuplicate: false,
      csrfToken,
      idempotencyKey: 'idem-key-1234567890',
      signal: active.signal,
    });
    active.abort();
    // A late response event arriving after abort must be ignored.
    FakeXhr.instances[0]!.respondJson(201, validResponse());
    await expect(abortedPromise).rejects.toMatchObject({ name: 'AbortError' });
    expect(FakeXhr.instances[0]!.aborted).toBe(true);

    const errorPromise = createDocumentUpload({
      file: pdfFile(),
      allowDuplicate: false,
      csrfToken,
      idempotencyKey: 'idem-key-1234567890',
    });
    FakeXhr.instances[1]!.emit('error');
    await expect(errorPromise).rejects.toMatchObject({ code: 'NETWORK_ERROR' });

    const timeoutPromise = createDocumentUpload({
      file: pdfFile(),
      allowDuplicate: false,
      csrfToken,
      idempotencyKey: 'idem-key-1234567890',
    });
    FakeXhr.instances[2]!.emit('timeout');
    await expect(timeoutPromise).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });

  test.each([
    ['non-JSON response', 201, '<html>ok</html>', 'text/html'],
    ['revision zero', 201, validResponse({ revision: '0' }), 'application/json'],
    [
      'missing duplicateWarning',
      201,
      validResponse({ duplicateWarning: 'yes' }),
      'application/json',
    ],
    [
      'non-contiguous page index',
      201,
      validResponse({
        file: {
          id: fileId,
          filename: 'a.pdf',
          position: 0,
          byteSize: 10,
          pages: [
            {
              id: pageId,
              fileId,
              sourcePageIndex: 1,
              mediaBox: { x: '0', y: '0', width: '10', height: '10' },
              cropBox: { x: '0', y: '0', width: '10', height: '10' },
              rotation: 0,
              userUnit: '1',
            },
          ],
        },
      }),
      'application/json',
    ],
    [
      'invalid rotation',
      201,
      validResponse({
        file: {
          id: fileId,
          filename: 'a.pdf',
          position: 0,
          byteSize: 10,
          pages: [
            {
              id: pageId,
              fileId,
              sourcePageIndex: 0,
              mediaBox: { x: '0', y: '0', width: '10', height: '10' },
              cropBox: { x: '0', y: '0', width: '10', height: '10' },
              rotation: 45,
              userUnit: '1',
            },
          ],
        },
      }),
      'application/json',
    ],
    [
      'mismatched page fileId',
      201,
      validResponse({
        file: {
          id: fileId,
          filename: 'a.pdf',
          position: 0,
          byteSize: 10,
          pages: [
            {
              id: pageId,
              fileId: docId,
              sourcePageIndex: 0,
              mediaBox: { x: '0', y: '0', width: '10', height: '10' },
              cropBox: { x: '0', y: '0', width: '10', height: '10' },
              rotation: 0,
              userUnit: '1',
            },
          ],
        },
      }),
      'application/json',
    ],
  ])('rejects invalid server payload: %s', async (_label, status, body, contentType) => {
    installXhr();
    const promise = createDocumentUpload({
      file: pdfFile(),
      allowDuplicate: false,
      csrfToken,
      idempotencyKey: 'idem-key-1234567890',
    });
    FakeXhr.instances[0]!.respondJson(status, body, contentType);
    await expect(promise).rejects.toMatchObject({ code: 'INVALID_API_RESPONSE' });
  });

  test('maps error codes to safe user-facing messages', () => {
    expect(mapUploadErrorMessage(new ApiError('INVALID_PDF', 422))).toBe(
      'This file could not be accepted as a valid PDF.',
    );
    expect(mapUploadErrorMessage(new ApiError('INVALID_CSRF_PROOF'))).toBe(
      'Upload authorization failed. Refresh and try again.',
    );
    expect(mapUploadErrorMessage(new ApiError('IDEMPOTENCY_CONFLICT', 409))).toBe(
      'This upload attempt cannot be reused. Remove and add the file again.',
    );
    expect(mapUploadErrorMessage(new Error('raw backend trace'))).toBe(
      'Upload could not be completed. Try again.',
    );
  });
});
