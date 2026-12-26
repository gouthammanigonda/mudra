import { createStore } from 'zustand/vanilla';
import type { UploadedPage } from '../../../api/documents';
import type { UploadItem } from '../../../shared/ui';

export type QueueItemState = UploadItem['state'];

export interface RevisionConflictState {
  currentRevision: string | null;
}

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
  /** Stable server-issued page IDs and geometry preserved across reorders and removals. */
  serverPages: readonly UploadedPage[] | null;
  state: QueueItemState;
}

export interface UploadQueueState {
  documentId: string | null;
  revision: string | null;
  lastUpdatedAt: string | null;
  revisionConflict: RevisionConflictState | null;
  /** Set when a non-idempotent server mutation ends ambiguously and requires reconciliation. */
  uncertainOutcome: string | null;
  entries: UploadQueueEntry[];
  enqueue: (entry: Omit<UploadQueueEntry, 'serverFileId' | 'serverPages' | 'state'>) => void;
  markUploading: (id: string) => void;
  setProgress: (id: string, progress: number | undefined) => void;
  markProcessing: (id: string) => void;
  markReady: (
    id: string,
    documentId: string,
    revision: string,
    serverFileId: string,
    serverPages?: readonly UploadedPage[],
  ) => void;
  markFailed: (id: string, message: string, options?: { newIdempotencyKey?: string }) => void;
  markCancelled: (id: string) => void;
  prepareRetry: (id: string) => UploadQueueEntry | undefined;
  applyFileOrder: (revision: string, updatedAt: string, orderedFileIds: readonly string[]) => void;
  applyFileRemoval: (id: string, revision: string, updatedAt: string) => void;
  markRevisionConflict: (currentRevision: string | null) => void;
  clearRevisionConflict: () => void;
  markUncertainOutcome: (message: string) => void;
  clearUncertainOutcome: () => void;
  remove: (id: string) => void;
  moveLocal: (id: string, direction: 'up' | 'down') => boolean;
  reset: () => void;
}

function updateEntry(
  entries: UploadQueueEntry[],
  id: string,
  updater: (entry: UploadQueueEntry) => UploadQueueEntry,
): UploadQueueEntry[] {
  return entries.map((entry) => (entry.id === id ? updater(entry) : entry));
}

export function getPersistedEntries(entries: readonly UploadQueueEntry[]): UploadQueueEntry[] {
  return entries.filter((entry) => entry.serverFileId !== null);
}

export function getLocalEntries(entries: readonly UploadQueueEntry[]): UploadQueueEntry[] {
  return entries.filter((entry) => entry.serverFileId === null);
}

/** Computes the server fileIds permutation when moving a persisted file among persisted files. */
export function computeReorderedServerFileIds(
  entries: readonly UploadQueueEntry[],
  id: string,
  direction: 'up' | 'down',
): string[] | null {
  const persisted = getPersistedEntries(entries);
  const index = persisted.findIndex((entry) => entry.id === id);
  if (index === -1) return null;
  const target = index + (direction === 'up' ? -1 : 1);
  if (target < 0 || target >= persisted.length) return null;
  const next = [...persisted];
  const first = next[index];
  const second = next[target];
  if (!first || !second) return null;
  next[index] = second;
  next[target] = first;
  return next.map((entry) => entry.serverFileId!);
}

/** Transient per-session Zustand store; no persistence middleware or server-cache mirror. */
export function createUploadQueueStore() {
  return createStore<UploadQueueState>((set, get) => ({
    documentId: null,
    revision: null,
    lastUpdatedAt: null,
    revisionConflict: null,
    uncertainOutcome: null,
    entries: [],
    enqueue(entry) {
      set((current) => ({
        entries: [
          ...current.entries,
          { ...entry, serverFileId: null, serverPages: null, state: { kind: 'queued' } },
        ],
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
    markReady(id, documentId, revision, serverFileId, serverPages) {
      set((current) => {
        const target = current.entries.find((entry) => entry.id === id);
        if (!target) return current;
        const confirmed: UploadQueueEntry = {
          ...target,
          file: null,
          serverFileId,
          serverPages: serverPages ? Object.freeze([...serverPages]) : null,
          state: { kind: 'ready' },
        };
        const rest = current.entries.filter((entry) => entry.id !== id);
        // Keep server-persisted entries grouped in server order ahead of local-only entries.
        return {
          documentId,
          revision,
          revisionConflict: null,
          uncertainOutcome: null,
          entries: [...getPersistedEntries(rest), confirmed, ...getLocalEntries(rest)],
        };
      });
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
      if (
        !target ||
        !target.file ||
        get().revisionConflict !== null ||
        get().uncertainOutcome !== null
      )
        return undefined;
      if (target.state.kind !== 'failed' && target.state.kind !== 'cancelled') return undefined;
      set((current) => ({
        entries: updateEntry(current.entries, id, (entry) => ({
          ...entry,
          state: { kind: 'queued' },
        })),
      }));
      return get().entries.find((entry) => entry.id === id);
    },
    applyFileOrder(revision, updatedAt, orderedFileIds) {
      set((current) => {
        const persisted = getPersistedEntries(current.entries);
        const byServerId = new Map(persisted.map((entry) => [entry.serverFileId!, entry]));
        if (
          orderedFileIds.length !== persisted.length ||
          orderedFileIds.some((serverId) => !byServerId.has(serverId))
        ) {
          return current;
        }
        const reordered = orderedFileIds.map((serverId) => byServerId.get(serverId)!);
        return {
          revision,
          lastUpdatedAt: updatedAt,
          revisionConflict: null,
          uncertainOutcome: null,
          entries: [...reordered, ...getLocalEntries(current.entries)],
        };
      });
    },
    applyFileRemoval(id, revision, updatedAt) {
      set((current) => ({
        revision,
        lastUpdatedAt: updatedAt,
        revisionConflict: null,
        uncertainOutcome: null,
        entries: current.entries.filter((entry) => entry.id !== id),
      }));
    },
    markRevisionConflict(currentRevision) {
      set({ revisionConflict: { currentRevision } });
    },
    clearRevisionConflict() {
      set({ revisionConflict: null });
    },
    markUncertainOutcome(message) {
      set({ uncertainOutcome: message });
    },
    clearUncertainOutcome() {
      set({ uncertainOutcome: null });
    },
    remove(id) {
      set((current) => ({
        entries: current.entries.filter((entry) => entry.id !== id),
      }));
    },
    moveLocal(id, direction) {
      let moved = false;
      set((current) => {
        const local = getLocalEntries(current.entries);
        const index = local.findIndex((entry) => entry.id === id);
        if (index === -1) return current;
        const target = index + (direction === 'up' ? -1 : 1);
        const first = local[index];
        const second = local[target];
        if (!first || !second) return current;
        const nextLocal = [...local];
        nextLocal[index] = second;
        nextLocal[target] = first;
        moved = true;
        return { entries: [...getPersistedEntries(current.entries), ...nextLocal] };
      });
      return moved;
    },
    reset() {
      set({
        documentId: null,
        revision: null,
        lastUpdatedAt: null,
        revisionConflict: null,
        uncertainOutcome: null,
        entries: [],
      });
    },
  }));
}

export type UploadQueueStore = ReturnType<typeof createUploadQueueStore>;
