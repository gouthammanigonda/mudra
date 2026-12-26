import { describe, expect, test } from 'vitest';
import type { UploadedPage } from '../../../api/documents';
import {
  computeReorderedServerFileIds,
  createUploadQueueStore,
  getLocalEntries,
  getPersistedEntries,
} from './uploadQueueStore';

function sampleFile(name = 'a.pdf') {
  return new File(['%PDF-1.7'], name, { type: 'application/pdf' });
}

function samplePage(fileId: string, pageId: string): UploadedPage {
  return {
    id: pageId,
    fileId,
    sourcePageIndex: 0,
    mediaBox: { x: '0', y: '0', width: '612', height: '792' },
    cropBox: { x: '0', y: '0', width: '612', height: '792' },
    rotation: 0,
    userUnit: '1',
  };
}

describe('uploadQueueStore', () => {
  test('transitions through uploading, progress, processing and ready while clearing file bytes', () => {
    const store = createUploadQueueStore();
    const file = sampleFile();
    const pages = [samplePage('file-1', 'page-1')];
    store.getState().enqueue({
      id: 'row-1',
      name: file.name,
      bytes: file.size,
      pages: 1,
      allowDuplicate: false,
      idempotencyKey: 'idem-key-1234567890',
      file,
    });

    expect(store.getState().entries[0]?.state).toEqual({ kind: 'queued' });
    store.getState().markUploading('row-1');
    store.getState().setProgress('row-1', 42);
    expect(store.getState().entries[0]?.state).toEqual({ kind: 'uploading', progress: 42 });

    store.getState().setProgress('row-1', undefined);
    expect(store.getState().entries[0]?.state).toEqual({ kind: 'uploading' });

    store.getState().markProcessing('row-1');
    expect(store.getState().entries[0]?.state).toEqual({ kind: 'processing' });

    // Progress updates after entering processing must not regress row state.
    store.getState().setProgress('row-1', 80);
    expect(store.getState().entries[0]?.state).toEqual({ kind: 'processing' });

    store.getState().markReady('row-1', 'doc-1', '1', 'file-1', pages);
    const ready = store.getState().entries[0]!;
    expect(store.getState().documentId).toBe('doc-1');
    expect(store.getState().revision).toBe('1');
    expect(ready.serverFileId).toBe('file-1');
    expect(ready.serverPages).toEqual(pages);
    expect(ready.file).toBeNull();
    expect(ready.state).toEqual({ kind: 'ready' });
  });

  test('preserves idempotency key on retry and blocks retry during revision conflict', () => {
    const store = createUploadQueueStore();
    const file = sampleFile();
    store.getState().enqueue({
      id: 'row-1',
      name: file.name,
      bytes: file.size,
      allowDuplicate: false,
      idempotencyKey: 'idem-key-original-0001',
      file,
    });

    store.getState().markFailed('row-1', 'Network error.');
    const retrySame = store.getState().prepareRetry('row-1');
    expect(retrySame?.idempotencyKey).toBe('idem-key-original-0001');
    expect(retrySame?.state).toEqual({ kind: 'queued' });
    expect(retrySame?.file).toBe(file);

    store
      .getState()
      .markFailed('row-1', 'Conflict.', { newIdempotencyKey: 'idem-key-rotated-0002' });
    store.getState().markRevisionConflict('9');
    expect(store.getState().prepareRetry('row-1')).toBeUndefined();

    store.getState().clearRevisionConflict();
    const retryRotated = store.getState().prepareRetry('row-1');
    expect(retryRotated?.idempotencyKey).toBe('idem-key-rotated-0002');
  });

  test('separates persisted server files from local entries during reorder and removal', () => {
    const store = createUploadQueueStore();
    const pagesA = [samplePage('srv-a', 'pg-a')];
    const pagesB = [samplePage('srv-b', 'pg-b')];
    for (const [id, name] of [
      ['row-a', 'a.pdf'],
      ['row-local-1', 'local-1.pdf'],
      ['row-b', 'b.pdf'],
      ['row-local-2', 'local-2.pdf'],
    ] as const) {
      store.getState().enqueue({
        id,
        name,
        bytes: 10,
        allowDuplicate: false,
        idempotencyKey: `idem-key-${id}-00001`,
        file: sampleFile(name),
      });
    }

    store.getState().markFailed('row-local-1', 'Failed');
    store.getState().markFailed('row-local-2', 'Failed');
    store.getState().markReady('row-a', 'doc-1', '1', 'srv-a', pagesA);
    store.getState().markReady('row-b', 'doc-1', '2', 'srv-b', pagesB);

    // Persisted entries stay grouped ahead of local-only entries.
    expect(getPersistedEntries(store.getState().entries).map((e) => e.id)).toEqual([
      'row-a',
      'row-b',
    ]);
    expect(getLocalEntries(store.getState().entries).map((e) => e.id)).toEqual([
      'row-local-1',
      'row-local-2',
    ]);
    expect(store.getState().entries.map((e) => e.id)).toEqual([
      'row-a',
      'row-b',
      'row-local-1',
      'row-local-2',
    ]);

    // Server permutation excludes local-only rows.
    expect(computeReorderedServerFileIds(store.getState().entries, 'row-b', 'up')).toEqual([
      'srv-b',
      'srv-a',
    ]);
    expect(computeReorderedServerFileIds(store.getState().entries, 'row-a', 'up')).toBeNull();
    expect(computeReorderedServerFileIds(store.getState().entries, 'row-b', 'down')).toBeNull();
    expect(computeReorderedServerFileIds(store.getState().entries, 'row-local-1', 'up')).toBeNull();

    // moveLocal reorders only local entries without crossing into persisted entries.
    expect(store.getState().moveLocal('row-local-1', 'up')).toBe(false);
    expect(store.getState().moveLocal('row-a', 'down')).toBe(false);
    expect(store.getState().moveLocal('row-local-2', 'up')).toBe(true);
    expect(store.getState().entries.map((e) => e.id)).toEqual([
      'row-a',
      'row-b',
      'row-local-2',
      'row-local-1',
    ]);

    // Mismatched server file order is ignored.
    store.getState().applyFileOrder('3', '2026-12-26T12:00:00.000Z', ['srv-a']);
    expect(store.getState().revision).toBe('2');

    // Valid confirmed reorder updates revision and preserves stable file/page IDs.
    store.getState().applyFileOrder('3', '2026-12-26T12:00:00.000Z', ['srv-b', 'srv-a']);
    expect(store.getState().revision).toBe('3');
    expect(store.getState().lastUpdatedAt).toBe('2026-12-26T12:00:00.000Z');
    expect(store.getState().entries.map((e) => e.id)).toEqual([
      'row-b',
      'row-a',
      'row-local-2',
      'row-local-1',
    ]);
    expect(store.getState().entries[0]?.serverPages).toEqual(pagesB);
    expect(store.getState().entries[1]?.serverPages).toEqual(pagesA);

    // Confirmed removal deletes only the target and leaves remaining IDs intact.
    store.getState().applyFileRemoval('row-b', '4', '2026-12-26T12:00:01.000Z');
    expect(store.getState().revision).toBe('4');
    expect(store.getState().lastUpdatedAt).toBe('2026-12-26T12:00:01.000Z');
    expect(store.getState().entries.map((e) => e.id)).toEqual([
      'row-a',
      'row-local-2',
      'row-local-1',
    ]);
    expect(store.getState().entries[0]?.serverPages).toEqual(pagesA);

    store.getState().reset();
    expect(store.getState()).toMatchObject({
      documentId: null,
      revision: null,
      lastUpdatedAt: null,
      revisionConflict: null,
      entries: [],
    });
  });

  test('allows retrying cancelled rows and blocks retrying ready or active rows', () => {
    const store = createUploadQueueStore();
    const file = sampleFile();
    store.getState().enqueue({
      id: 'row-1',
      name: file.name,
      bytes: file.size,
      allowDuplicate: false,
      idempotencyKey: 'idem-key-1234567890',
      file,
    });

    store.getState().markCancelled('row-1');
    expect(store.getState().prepareRetry('row-1')?.state).toEqual({ kind: 'queued' });

    store.getState().markUploading('row-1');
    expect(store.getState().prepareRetry('row-1')).toBeUndefined();

    store.getState().markReady('row-1', 'doc-1', '1', 'file-1');
    expect(store.getState().prepareRetry('row-1')).toBeUndefined();
  });

  test('cancelling one queued row does not cancel other entries', () => {
    const store = createUploadQueueStore();
    for (const id of ['row-1', 'row-2']) {
      store.getState().enqueue({
        id,
        name: `${id}.pdf`,
        bytes: 10,
        allowDuplicate: false,
        idempotencyKey: `idem-${id}-1234567890`,
        file: sampleFile(`${id}.pdf`),
      });
    }
    store.getState().markUploading('row-1');
    store.getState().markCancelled('row-1');
    expect(store.getState().entries[0]?.state).toEqual({ kind: 'cancelled' });
    expect(store.getState().entries[1]?.state).toEqual({ kind: 'queued' });
  });

  test('uncertain server outcome blocks retry until cleared or reset', () => {
    const store = createUploadQueueStore();
    store.getState().enqueue({
      id: 'row-1',
      name: 'a.pdf',
      bytes: 10,
      allowDuplicate: false,
      idempotencyKey: 'idem-row-1-1234567890',
      file: sampleFile('a.pdf'),
    });
    store.getState().markFailed('row-1', 'Network error.');
    store.getState().markUncertainOutcome('Server confirmation lost.');
    expect(store.getState().prepareRetry('row-1')).toBeUndefined();

    store.getState().clearUncertainOutcome();
    expect(store.getState().prepareRetry('row-1')?.state).toEqual({ kind: 'queued' });

    store.getState().markUncertainOutcome('Lost again.');
    store.getState().reset();
    expect(store.getState().uncertainOutcome).toBeNull();
  });
});
