import { afterEach, describe, expect, test, vi } from 'vitest';
import { ApiError } from '../ApiError';
import {
  mapFileOrderErrorMessage,
  mapFileRemovalErrorMessage,
  removeDocumentFile,
  reorderDocumentFiles,
} from './files.api';

const csrfToken = 'a'.repeat(43);
const docId = '11111111-1111-4111-8111-111111111111';
const fileA = '22222222-2222-4222-8222-222222222222';
const fileB = '33333333-3333-4333-8333-333333333333';
const fileC = '44444444-4444-4444-8444-444444444444';
const requestId = '55555555-5555-4555-8555-555555555555';
const instant = '2026-12-26T12:00:00.123Z';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('document file reorder API (PR #206)', () => {
  test('sends strict PUT body and decodes confirmed FileOrderResult', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        data: { revision: '3', updatedAt: instant, fileIds: [fileB, fileA] },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await reorderDocumentFiles({
      documentId: docId,
      expectedRevision: '2',
      fileIds: [fileB, fileA],
      csrfToken,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`/api/v1/documents/${docId}/files/order`);
    expect(init?.method).toBe('PUT');
    expect((init?.headers as Headers).get('X-Mudra-CSRF')).toBe(csrfToken);
    expect((init?.headers as Headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(String(init?.body))).toEqual({
      expectedRevision: '2',
      fileIds: [fileB, fileA],
    });
    expect(result).toEqual({
      revision: '3',
      updatedAt: instant,
      fileIds: [fileB, fileA],
    });
    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result.fileIds)).toBe(true);
  });

  test('allows revision zero and rejects invalid requests before network access', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        data: { revision: '0', updatedAt: instant, fileIds: [fileA] },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      reorderDocumentFiles({
        documentId: docId,
        expectedRevision: '0',
        fileIds: [fileA],
        csrfToken,
      }),
    ).resolves.toMatchObject({ revision: '0' });
    fetchMock.mockClear();

    expect(() =>
      reorderDocumentFiles({
        documentId: 'bad-id',
        expectedRevision: '1',
        fileIds: [fileA],
        csrfToken,
      }),
    ).toThrow(ApiError);
    expect(() =>
      reorderDocumentFiles({
        documentId: docId,
        expectedRevision: '00',
        fileIds: [fileA],
        csrfToken,
      }),
    ).toThrow(ApiError);
    expect(() =>
      reorderDocumentFiles({
        documentId: docId,
        expectedRevision: '18446744073709551616',
        fileIds: [fileA],
        csrfToken,
      }),
    ).toThrow(ApiError);
    expect(() =>
      reorderDocumentFiles({
        documentId: docId,
        expectedRevision: '1',
        fileIds: [fileA, fileA],
        csrfToken,
      }),
    ).toThrow(ApiError);
    expect(() =>
      reorderDocumentFiles({
        documentId: docId,
        expectedRevision: '1',
        fileIds: ['AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA'],
        csrfToken,
      }),
    ).toThrow(ApiError);
    expect(() =>
      reorderDocumentFiles({
        documentId: docId,
        expectedRevision: '1',
        fileIds: Array.from({ length: 11 }, () => fileA),
        csrfToken,
      }),
    ).toThrow(ApiError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test.each([
    ['mismatched fileIds', { revision: '3', updatedAt: instant, fileIds: [fileA, fileC] }],
    ['duplicate fileIds', { revision: '3', updatedAt: instant, fileIds: [fileA, fileA] }],
    [
      'non-Z timestamp',
      { revision: '3', updatedAt: '2026-12-26T12:00:00.123+00:00', fileIds: [fileA, fileB] },
    ],
    [
      'invalid revision',
      { revision: '18446744073709551616', updatedAt: instant, fileIds: [fileA, fileB] },
    ],
  ])('rejects malformed reorder response: %s', async (_label, data) => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ data })));
    await expect(
      reorderDocumentFiles({
        documentId: docId,
        expectedRevision: '2',
        fileIds: [fileA, fileB],
        csrfToken,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_API_RESPONSE' });
  });

  test('preserves currentRevision on 409 REVISION_CONFLICT without raw message leak', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse(
          {
            error: {
              code: 'REVISION_CONFLICT',
              message: 'internal detail',
              requestId,
              currentRevision: '7',
            },
          },
          409,
        ),
      ),
    );
    await expect(
      reorderDocumentFiles({
        documentId: docId,
        expectedRevision: '2',
        fileIds: [fileB, fileA],
        csrfToken,
      }),
    ).rejects.toMatchObject({
      code: 'REVISION_CONFLICT',
      status: 409,
      requestId,
      currentRevision: '7',
      message: 'The request could not be completed.',
    });
  });
});

describe('document file removal API (PR #207 contract)', () => {
  test('sends strict DELETE body with confirmFieldRemoval and decodes RevisionResult', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        data: { revision: '4', updatedAt: instant },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await removeDocumentFile({
      documentId: docId,
      fileId: fileB,
      expectedRevision: '3',
      confirmFieldRemoval: true,
      csrfToken,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`/api/v1/documents/${docId}/files/${fileB}`);
    expect(init?.method).toBe('DELETE');
    expect((init?.headers as Headers).get('X-Mudra-CSRF')).toBe(csrfToken);
    expect(JSON.parse(String(init?.body))).toEqual({
      expectedRevision: '3',
      confirmFieldRemoval: true,
    });
    expect(result).toEqual({ revision: '4', updatedAt: instant });
    expect(Object.isFrozen(result)).toBe(true);
  });

  test('rejects invalid removal inputs before network access', () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);

    expect(() =>
      removeDocumentFile({
        documentId: docId,
        fileId: 'bad-file',
        expectedRevision: '3',
        confirmFieldRemoval: false,
        csrfToken,
      }),
    ).toThrow(ApiError);
    expect(() =>
      removeDocumentFile({
        documentId: docId,
        fileId: fileA,
        expectedRevision: '-1',
        confirmFieldRemoval: false,
        csrfToken,
      }),
    ).toThrow(ApiError);
    expect(() =>
      removeDocumentFile({
        documentId: docId,
        fileId: fileA,
        expectedRevision: '1',
        confirmFieldRemoval: 'true' as unknown as boolean,
        csrfToken,
      }),
    ).toThrow(ApiError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('ignores stale response settlement after AbortController abort', async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockImplementation(
        (_url, init) =>
          new Promise<Response>((resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
              resolve(
                jsonResponse({ data: { revision: '9', updatedAt: instant, fileIds: [fileA] } }),
              );
            });
          }),
      ),
    );
    const pending = reorderDocumentFiles({
      documentId: docId,
      expectedRevision: '1',
      fileIds: [fileA],
      csrfToken,
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  test('maps reorder and removal errors to safe user messages', () => {
    expect(mapFileOrderErrorMessage(new ApiError('REVISION_CONFLICT', 409))).toBe(
      'This draft changed. Refresh before reordering files.',
    );
    expect(mapFileOrderErrorMessage(new ApiError('INVALID_CSRF_PROOF'))).toBe(
      'Reorder authorization failed. Refresh and try again.',
    );
    expect(mapFileOrderErrorMessage(new Error('raw stack'))).toBe(
      'File order could not be saved. Try again.',
    );
    expect(mapFileRemovalErrorMessage(new ApiError('INVALID_STATE', 409))).toBe(
      'This file cannot be removed. Drafts must keep at least one PDF.',
    );
    expect(mapFileRemovalErrorMessage(new ApiError('REVISION_CONFLICT', 409))).toBe(
      'This draft changed. Refresh before removing files.',
    );
    expect(mapFileRemovalErrorMessage(new Error('raw stack'))).toBe(
      'File could not be removed. Try again.',
    );
  });
});
