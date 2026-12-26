import { afterEach, describe, expect, test, vi } from 'vitest';
import { ApiError } from '../ApiError';
import { getDocumentFileContent, mapFileContentErrorMessage } from './content.api';

const docId = '11111111-1111-4111-8111-111111111111';
const fileId = '22222222-2222-4222-8222-222222222222';
const requestId = '33333333-3333-4333-8333-333333333333';
const samplePdf = new TextEncoder().encode('%PDF-1.7\nsynthetic');

function pdfResponse(
  bytes: Uint8Array,
  init?: { status?: number; headers?: Record<string, string> },
) {
  const body = new Blob([Uint8Array.from(bytes)], { type: 'application/pdf' });
  return new Response(body, {
    status: init?.status ?? 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Length': String(bytes.byteLength),
      ...init?.headers,
    },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('document file content API (PDF-READ-01 whole-file-first)', () => {
  test('fetches whole PDF bytes with same-origin security and no Range header', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(pdfResponse(samplePdf));
    vi.stubGlobal('fetch', fetchMock);

    const bytes = await getDocumentFileContent({ documentId: docId, fileId });
    expect(bytes).toEqual(samplePdf);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`/api/v1/documents/${docId}/files/${fileId}/content`);
    expect(init?.method).toBe('GET');
    expect(init?.credentials).toBe('same-origin');
    expect(init?.mode).toBe('same-origin');
    expect(init?.cache).toBe('no-store');
    expect(init?.redirect).toBe('error');
    expect(init?.referrerPolicy).toBe('no-referrer');
    const headers = init?.headers as Headers;
    expect(headers.has('Range')).toBe(false);
    expect(headers.get('Accept')).toBe('application/pdf, application/json;q=0.9');
  });

  test('rejects invalid IDs and maxBytes before network access', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);

    await expect(getDocumentFileContent({ documentId: 'bad', fileId })).rejects.toMatchObject({
      code: 'INVALID_API_PATH',
    });
    await expect(
      getDocumentFileContent({
        documentId: docId,
        fileId: 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_API_PATH' });
    await expect(
      getDocumentFileContent({ documentId: docId, fileId, maxBytes: 0 }),
    ).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
    await expect(
      getDocumentFileContent({ documentId: docId, fileId, maxBytes: 25_000_001 }),
    ).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('rejects 206 partial content, wrong media type and non-PDF magic bytes', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(pdfResponse(samplePdf, { status: 206 }))
        .mockResolvedValueOnce(
          new Response('<html>bad</html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          }),
        )
        .mockResolvedValueOnce(pdfResponse(new TextEncoder().encode('not a pdf'))),
    );

    await expect(getDocumentFileContent({ documentId: docId, fileId })).rejects.toMatchObject({
      code: 'INVALID_API_RESPONSE',
      status: 206,
    });
    await expect(getDocumentFileContent({ documentId: docId, fileId })).rejects.toMatchObject({
      code: 'INVALID_API_RESPONSE',
    });
    await expect(getDocumentFileContent({ documentId: docId, fileId })).rejects.toMatchObject({
      code: 'INVALID_API_RESPONSE',
    });
  });

  test('rejects oversized Content-Length and streaming chunks exceeding maxBytes', async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    const oversizedStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]));
        controller.enqueue(new Uint8Array(20));
      },
      cancel,
    });

    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          pdfResponse(samplePdf, {
            headers: { 'Content-Length': String(100) },
          }),
        )
        .mockResolvedValueOnce(
          new Response(oversizedStream, {
            status: 200,
            headers: { 'Content-Type': 'application/pdf' },
          }),
        ),
    );

    await expect(
      getDocumentFileContent({ documentId: docId, fileId, maxBytes: 10 }),
    ).rejects.toMatchObject({ code: 'UPLOAD_TOO_LARGE' });
    await expect(
      getDocumentFileContent({ documentId: docId, fileId, maxBytes: 10 }),
    ).rejects.toMatchObject({ code: 'UPLOAD_TOO_LARGE' });
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  test('rejects truncated body whose length mismatches Content-Length', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        pdfResponse(samplePdf, {
          headers: { 'Content-Length': String(samplePdf.byteLength + 10) },
        }),
      ),
    );
    await expect(getDocumentFileContent({ documentId: docId, fileId })).rejects.toMatchObject({
      code: 'INVALID_API_RESPONSE',
    });
  });

  test('maps JSON error responses safely without leaking raw messages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'RESOURCE_UNAVAILABLE',
              message: 'private storage key',
              requestId,
            },
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    await expect(getDocumentFileContent({ documentId: docId, fileId })).rejects.toMatchObject({
      code: 'RESOURCE_UNAVAILABLE',
      status: 404,
      requestId,
      message: 'The request could not be completed.',
    });
  });

  test('handles pre-aborted and mid-flight aborted requests safely', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    const preAborted = new AbortController();
    preAborted.abort();
    await expect(
      getDocumentFileContent({ documentId: docId, fileId, signal: preAborted.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock).not.toHaveBeenCalled();

    const active = new AbortController();
    fetchMock.mockImplementationOnce(
      (_url, init) =>
        new Promise<Response>((resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
            resolve(pdfResponse(samplePdf));
          });
        }),
    );
    const pending = getDocumentFileContent({ documentId: docId, fileId, signal: active.signal });
    active.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  test('cancels unconsumed bodies on early rejection and bounds error bodies', async () => {
    const openStream = () => {
      const cancel = vi.fn().mockResolvedValue(undefined);
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]));
        },
        cancel,
      });
      return { stream, cancel };
    };

    const cases = [
      {
        status: 206,
        headers: { 'Content-Type': 'application/pdf', 'Content-Length': '5' },
        code: 'INVALID_API_RESPONSE',
      },
      {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
        code: 'INVALID_API_RESPONSE',
      },
      {
        status: 200,
        headers: { 'Content-Type': 'application/pdf', 'Content-Length': 'abc' },
        code: 'INVALID_API_RESPONSE',
      },
      {
        status: 200,
        headers: { 'Content-Type': 'application/pdf', 'Content-Length': '0' },
        code: 'INVALID_API_RESPONSE',
      },
      {
        status: 200,
        headers: { 'Content-Type': 'application/pdf', 'Content-Length': '999999' },
        code: 'UPLOAD_TOO_LARGE',
      },
      {
        status: 503,
        headers: { 'Content-Type': 'text/plain' },
        code: 'HTTP_ERROR',
      },
      {
        status: 503,
        headers: { 'Content-Type': 'application/json', 'Content-Length': '20000' },
        code: 'HTTP_ERROR',
      },
    ];

    const cancels: Array<ReturnType<typeof vi.fn>> = [];
    const fetchMock = vi.fn<typeof fetch>();
    for (const entry of cases) {
      const { stream, cancel } = openStream();
      cancels.push(cancel);
      fetchMock.mockResolvedValueOnce(
        new Response(stream, { status: entry.status, headers: entry.headers }),
      );
    }
    vi.stubGlobal('fetch', fetchMock);

    for (const entry of cases) {
      await expect(
        getDocumentFileContent({ documentId: docId, fileId, maxBytes: 100 }),
      ).rejects.toMatchObject({ code: entry.code });
    }
    for (const cancel of cancels) {
      expect(cancel).toHaveBeenCalledTimes(1);
    }
  });

  test('maps content error codes to safe user-facing messages', () => {
    expect(mapFileContentErrorMessage(new ApiError('AUTHENTICATION_REQUIRED', 401))).toBe(
      'Sign in again to preview this PDF.',
    );
    expect(mapFileContentErrorMessage(new ApiError('FORBIDDEN', 403))).toBe(
      'Verify your email before previewing this PDF.',
    );
    expect(mapFileContentErrorMessage(new ApiError('RESOURCE_UNAVAILABLE', 404))).toBe(
      'This PDF is no longer available in the draft.',
    );
    expect(mapFileContentErrorMessage(new ApiError('UPLOAD_TOO_LARGE'))).toBe(
      'This PDF exceeds the permitted preview size limit.',
    );
    expect(mapFileContentErrorMessage(new Error('raw trace'))).toBe(
      'PDF preview could not be loaded. Try again.',
    );
  });
});
