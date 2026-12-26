import { describe, expect, test } from 'vitest';
import { createUploadQueueStore } from './uploadQueueStore';

function sampleFile(name = 'a.pdf') {
  return new File(['%PDF-1.7'], name, { type: 'application/pdf' });
}

describe('uploadQueueStore', () => {
  test('transitions through uploading, progress, processing and ready while clearing file bytes', () => {
    const store = createUploadQueueStore();
    const file = sampleFile();
    store.getState().enqueue({
      id: 'row-1',
      name: file.name,
      bytes: file.size,
      pages: 2,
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

    store.getState().markReady('row-1', 'doc-1', '1', 'file-1');
    const ready = store.getState().entries[0]!;
    expect(store.getState().documentId).toBe('doc-1');
    expect(store.getState().revision).toBe('1');
    expect(ready.serverFileId).toBe('file-1');
    expect(ready.file).toBeNull();
    expect(ready.state).toEqual({ kind: 'ready' });
  });

  test('preserves idempotency key on retry and regenerates only when requested', () => {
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
    const retryRotated = store.getState().prepareRetry('row-1');
    expect(retryRotated?.idempotencyKey).toBe('idem-key-rotated-0002');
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

  test('moves, removes and resets entries safely', () => {
    const store = createUploadQueueStore();
    store.getState().enqueue({
      id: 'row-1',
      name: 'first.pdf',
      bytes: 10,
      allowDuplicate: false,
      idempotencyKey: 'idem-key-first-00001',
      file: sampleFile('first.pdf'),
    });
    store.getState().enqueue({
      id: 'row-2',
      name: 'second.pdf',
      bytes: 10,
      allowDuplicate: false,
      idempotencyKey: 'idem-key-second-0002',
      file: sampleFile('second.pdf'),
    });

    store.getState().move('row-1', 'up');
    expect(store.getState().entries.map((entry) => entry.id)).toEqual(['row-1', 'row-2']);

    store.getState().move('row-2', 'up');
    expect(store.getState().entries.map((entry) => entry.id)).toEqual(['row-2', 'row-1']);

    store.getState().remove('row-2');
    expect(store.getState().entries.map((entry) => entry.id)).toEqual(['row-1']);

    store.getState().markReady('row-1', 'doc-1', '1', 'file-1');
    store.getState().reset();
    expect(store.getState()).toMatchObject({ documentId: null, revision: null, entries: [] });
  });
});
