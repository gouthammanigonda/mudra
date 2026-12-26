import { createStore } from 'zustand/vanilla';
import type { UploadItem } from '../../../shared/ui';

export type QueueItemState = UploadItem['state'];

export interface UploadQueueEntry {
  id: string;
  name: string;
  bytes: number;
  pages?: number;
  allowDuplicate: boolean;
  idempotencyKey: string;
  /** Held in memory only for failed/cancelled retries; cleared once ready or removed. */
  file: File | null;
  serverFileId: string | null;
  state: QueueItemState;
}

export interface UploadQueueState {
  documentId: string | null;
  revision: string | null;
  entries: UploadQueueEntry[];
  enqueue: (entry: Omit<UploadQueueEntry, 'serverFileId' | 'state'>) => void;
  markUploading: (id: string) => void;
  setProgress: (id: string, progress: number | undefined) => void;
  markProcessing: (id: string) => void;
  markReady: (id: string, documentId: string, revision: string, serverFileId: string) => void;
  markFailed: (id: string, message: string, options?: { newIdempotencyKey?: string }) => void;
  markCancelled: (id: string) => void;
  prepareRetry: (id: string) => UploadQueueEntry | undefined;
  remove: (id: string) => void;
  move: (id: string, direction: 'up' | 'down') => void;
  reset: () => void;
}

function updateEntry(
  entries: UploadQueueEntry[],
  id: string,
  updater: (entry: UploadQueueEntry) => UploadQueueEntry,
): UploadQueueEntry[] {
  return entries.map((entry) => (entry.id === id ? updater(entry) : entry));
}

/** Transient per-session Zustand store; no persistence middleware or server-cache mirror. */
export function createUploadQueueStore() {
  return createStore<UploadQueueState>((set, get) => ({
    documentId: null,
    revision: null,
    entries: [],
    enqueue(entry) {
      set((current) => ({
        entries: [...current.entries, { ...entry, serverFileId: null, state: { kind: 'queued' } }],
      }));
    },
    markUploading(id) {
      set((current) => ({
        entries: updateEntry(current.entries, id, (entry) => ({
          ...entry,
          state: { kind: 'uploading' },
        })),
      }));
    },
    setProgress(id, progress) {
      set((current) => ({
        entries: updateEntry(current.entries, id, (entry) =>
          entry.state.kind === 'uploading'
            ? {
                ...entry,
                state:
                  progress === undefined ? { kind: 'uploading' } : { kind: 'uploading', progress },
              }
            : entry,
        ),
      }));
    },
    markProcessing(id) {
      set((current) => ({
        entries: updateEntry(current.entries, id, (entry) => ({
          ...entry,
          state: { kind: 'processing' },
        })),
      }));
    },
    markReady(id, documentId, revision, serverFileId) {
      set((current) => ({
        documentId,
        revision,
        entries: updateEntry(current.entries, id, (entry) => ({
          ...entry,
          file: null,
          serverFileId,
          state: { kind: 'ready' },
        })),
      }));
    },
    markFailed(id, message, options) {
      set((current) => ({
        entries: updateEntry(current.entries, id, (entry) => ({
          ...entry,
          ...(options?.newIdempotencyKey ? { idempotencyKey: options.newIdempotencyKey } : {}),
          state: { kind: 'failed', message },
        })),
      }));
    },
    markCancelled(id) {
      set((current) => ({
        entries: updateEntry(current.entries, id, (entry) => ({
          ...entry,
          state: { kind: 'cancelled' },
        })),
      }));
    },
    prepareRetry(id) {
      const target = get().entries.find((entry) => entry.id === id);
      if (!target || !target.file) return undefined;
      if (target.state.kind !== 'failed' && target.state.kind !== 'cancelled') return undefined;
      set((current) => ({
        entries: updateEntry(current.entries, id, (entry) => ({
          ...entry,
          state: { kind: 'queued' },
        })),
      }));
      return get().entries.find((entry) => entry.id === id);
    },
    remove(id) {
      set((current) => ({
        entries: current.entries.filter((entry) => entry.id !== id),
      }));
    },
    move(id, direction) {
      set((current) => {
        const index = current.entries.findIndex((entry) => entry.id === id);
        const target = index + (direction === 'up' ? -1 : 1);
        const first = current.entries[index];
        const second = current.entries[target];
        if (!first || !second) return current;
        const next = [...current.entries];
        next[index] = second;
        next[target] = first;
        return { entries: next };
      });
    },
    reset() {
      set({ documentId: null, revision: null, entries: [] });
    },
  }));
}

export type UploadQueueStore = ReturnType<typeof createUploadQueueStore>;
