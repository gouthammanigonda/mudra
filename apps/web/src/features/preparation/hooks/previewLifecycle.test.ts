import type { PDFDocumentProxy } from 'pdfjs-dist';
import { describe, expect, test, vi } from 'vitest';
import type { OpenedLocalPdf } from '../../../shared/pdf/localPdfEngine';
import {
  previewTargetKey,
  selectVisiblePreviewState,
  startPreviewLoad,
  type PreviewKeyedState,
  type ServerPreviewTarget,
} from './previewLifecycle';

const docA: ServerPreviewTarget = {
  documentId: '11111111-1111-4111-8111-111111111111',
  fileId: '22222222-2222-4222-8222-222222222222',
  maxPages: 50,
};
const docB: ServerPreviewTarget = {
  documentId: '11111111-1111-4111-8111-111111111111',
  fileId: '33333333-3333-4333-8333-333333333333',
  maxPages: 50,
};
const sampleBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function fakeOpened(label: string) {
  const close = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const proxy = { numPages: 1, label } as unknown as PDFDocumentProxy;
  const resource: OpenedLocalPdf = {
    document: proxy,
    digest: label,
    pages: [],
    close,
  };
  return { resource, proxy, close };
}

async function flushMicrotasks() {
  for (let i = 0; i < 6; i++) await Promise.resolve();
}

describe('previewLifecycle', () => {
  test('never exposes stale document A during switch to B or local preview', () => {
    const keyA = previewTargetKey(docA, 0)!;
    const keyB = previewTargetKey(docB, 0)!;
    const readyA = fakeOpened('A');
    const entryA: PreviewKeyedState = {
      key: keyA,
      state: { kind: 'ready', document: readyA.proxy },
    };

    expect(selectVisiblePreviewState(entryA, keyA)).toEqual({
      kind: 'ready',
      document: readyA.proxy,
    });
    // Render immediately after switching to B must return loading even before effect cleanup.
    expect(selectVisiblePreviewState(entryA, keyB)).toEqual({ kind: 'loading' });
    // Switching to local preview (target = null) must immediately return idle.
    expect(selectVisiblePreviewState(entryA, null)).toEqual({ kind: 'idle' });
  });

  test('ignores late completion of A after switching to B and disposes A once', async () => {
    const keyA = previewTargetKey(docA, 0)!;
    const keyB = previewTargetKey(docB, 0)!;
    const openA = deferred<OpenedLocalPdf>();
    const openB = deferred<OpenedLocalPdf>();
    const openedA = fakeOpened('A');
    const openedB = fakeOpened('B');
    const states: PreviewKeyedState[] = [];

    const stopA = startPreviewLoad(
      keyA,
      docA,
      {
        fetchBytes: async () => sampleBytes,
        openPdf: () => openA.promise,
        mapError: () => 'err',
      },
      (next) => states.push(next),
    );
    await flushMicrotasks();

    // Switch to B before A finishes decoding.
    stopA();
    const stopB = startPreviewLoad(
      keyB,
      docB,
      {
        fetchBytes: async () => sampleBytes,
        openPdf: () => openB.promise,
        mapError: () => 'err',
      },
      (next) => states.push(next),
    );
    await flushMicrotasks();

    openB.resolve(openedB.resource);
    await flushMicrotasks();
    openA.resolve(openedA.resource);
    await flushMicrotasks();

    expect(openedA.close).toHaveBeenCalledTimes(1);
    expect(openedB.close).not.toHaveBeenCalled();
    expect(states.at(-1)).toEqual({
      key: keyB,
      state: { kind: 'ready', document: openedB.proxy },
    });

    // Repeated cleanup must not double-destroy B.
    stopB();
    stopB();
    expect(openedB.close).toHaveBeenCalledTimes(1);
  });

  test('unmount during download aborts fetch and skips PDF decoding', async () => {
    const keyA = previewTargetKey(docA, 0)!;
    const fetchA = deferred<Uint8Array<ArrayBuffer>>();
    const openPdf = vi.fn();
    let capturedSignal: AbortSignal | undefined;
    const states: PreviewKeyedState[] = [];

    const stop = startPreviewLoad(
      keyA,
      docA,
      {
        fetchBytes: (_target, signal) => {
          capturedSignal = signal;
          return fetchA.promise;
        },
        openPdf,
        mapError: () => 'err',
      },
      (next) => states.push(next),
    );

    stop();
    expect(capturedSignal?.aborted).toBe(true);
    fetchA.resolve(sampleBytes);
    await flushMicrotasks();

    expect(openPdf).not.toHaveBeenCalled();
    expect(states).toEqual([{ key: keyA, state: { kind: 'loading' } }]);
  });

  test('unmount during decoding destroys late proxy once without emitting ready', async () => {
    const keyA = previewTargetKey(docA, 0)!;
    const openA = deferred<OpenedLocalPdf>();
    const openedA = fakeOpened('A');
    const states: PreviewKeyedState[] = [];

    const stop = startPreviewLoad(
      keyA,
      docA,
      {
        fetchBytes: async () => sampleBytes,
        openPdf: () => openA.promise,
        mapError: () => 'err',
      },
      (next) => states.push(next),
    );
    await flushMicrotasks();

    stop();
    openA.resolve(openedA.resource);
    await flushMicrotasks();

    expect(openedA.close).toHaveBeenCalledTimes(1);
    expect(states).toEqual([{ key: keyA, state: { kind: 'loading' } }]);
  });

  test('retry advances key, clears stale error immediately and loads successfully', async () => {
    const failKey = previewTargetKey(docA, 0)!;
    const retryKey = previewTargetKey(docA, 1)!;
    const openedA = fakeOpened('A');
    let latest: PreviewKeyedState = { key: null, state: { kind: 'idle' } };

    startPreviewLoad(
      failKey,
      docA,
      {
        fetchBytes: async () => {
          throw new Error('boom');
        },
        openPdf: async () => openedA.resource,
        mapError: () => 'Preview unavailable.',
      },
      (next) => {
        latest = next;
      },
    );
    await flushMicrotasks();
    expect(selectVisiblePreviewState(latest, failKey)).toEqual({
      kind: 'error',
      message: 'Preview unavailable.',
    });

    // Incrementing retryToken immediately yields loading rather than stale error.
    expect(selectVisiblePreviewState(latest, retryKey)).toEqual({ kind: 'loading' });

    const stopRetry = startPreviewLoad(
      retryKey,
      docA,
      {
        fetchBytes: async () => sampleBytes,
        openPdf: async () => openedA.resource,
        mapError: () => 'Preview unavailable.',
      },
      (next) => {
        latest = next;
      },
    );
    await flushMicrotasks();
    expect(selectVisiblePreviewState(latest, retryKey)).toEqual({
      kind: 'ready',
      document: openedA.proxy,
    });
    stopRetry();
    expect(openedA.close).toHaveBeenCalledTimes(1);
  });
});
