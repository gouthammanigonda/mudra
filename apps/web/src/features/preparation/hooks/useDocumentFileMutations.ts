import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { ApiError } from '../../../api/ApiError';
import {
  mapFileOrderErrorMessage,
  mapFileRemovalErrorMessage,
  removeDocumentFile,
  reorderDocumentFiles,
  type RemoveDocumentFileInput,
  type RemoveDocumentFileResult,
  type ReorderDocumentFilesInput,
  type ReorderDocumentFilesResult,
} from '../../../api/documents';
import {
  computeReorderedServerFileIds,
  getPersistedEntries,
  type UploadQueueStore,
} from '../model/uploadQueueStore';

type MutationOutcome<T> = { ok: true; data: T } | { ok: false; message: string };

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function isUncertainOutcome(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === 'NETWORK_ERROR' ||
      error.code === 'TEMPORARY_UNAVAILABLE' ||
      error.code === 'INVALID_API_RESPONSE')
  );
}

/** Coordinates server-persisted reorder and removal mutations against the draft revision. */
export function useDocumentFileMutations(store: UploadQueueStore, csrfToken: string) {
  const controllerRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const unmountedRef = useRef(false);

  const reorderMutation = useMutation<
    ReorderDocumentFilesResult,
    unknown,
    ReorderDocumentFilesInput
  >({
    mutationKey: ['documents', 'files', 'order'],
    mutationFn: (variables) => reorderDocumentFiles(variables),
    retry: false,
    gcTime: 0,
  });

  const removeMutation = useMutation<RemoveDocumentFileResult, unknown, RemoveDocumentFileInput>({
    mutationKey: ['documents', 'files', 'remove'],
    mutationFn: (variables) => removeDocumentFile(variables),
    retry: false,
    gcTime: 0,
  });

  const reorderMutateAsync = reorderMutation.mutateAsync;
  const removeMutateAsync = removeMutation.mutateAsync;

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      controllerRef.current?.abort();
      controllerRef.current = null;
      inFlightRef.current = false;
    };
  }, []);

  const reorderFile = useCallback(
    async (
      entryId: string,
      direction: 'up' | 'down',
    ): Promise<MutationOutcome<ReorderDocumentFilesResult> | null> => {
      if (inFlightRef.current || unmountedRef.current) return null;
      const state = store.getState();
      if (state.revisionConflict !== null) {
        return { ok: false, message: 'This draft changed. Refresh before reordering files.' };
      }
      if (state.uncertainOutcome !== null) {
        return { ok: false, message: state.uncertainOutcome };
      }
      if (!state.documentId || !state.revision) {
        return { ok: false, message: 'No server draft exists yet.' };
      }
      const nextFileIds = computeReorderedServerFileIds(state.entries, entryId, direction);
      if (!nextFileIds) return null;

      inFlightRef.current = true;
      const controller = new AbortController();
      controllerRef.current = controller;
      try {
        const result = await reorderMutateAsync({
          documentId: state.documentId,
          expectedRevision: state.revision,
          fileIds: nextFileIds,
          csrfToken,
          signal: controller.signal,
        });
        if (controller.signal.aborted || unmountedRef.current) return null;
        store.getState().applyFileOrder(result.revision, result.updatedAt, result.fileIds);
        return { ok: true, data: result };
      } catch (error) {
        if (unmountedRef.current || controller.signal.aborted || isAbortError(error)) return null;
        if (error instanceof ApiError && error.code === 'REVISION_CONFLICT') {
          store.getState().markRevisionConflict(error.currentRevision);
        } else if (isUncertainOutcome(error)) {
          store
            .getState()
            .markUncertainOutcome(
              'Server confirmation for reordering was lost. Refresh the draft to reconcile state.',
            );
        }
        return { ok: false, message: mapFileOrderErrorMessage(error) };
      } finally {
        if (controllerRef.current === controller) controllerRef.current = null;
        inFlightRef.current = false;
      }
    },
    [csrfToken, reorderMutateAsync, store],
  );

  const removeFile = useCallback(
    async (
      entryId: string,
      options: { confirmFieldRemoval: boolean },
    ): Promise<MutationOutcome<RemoveDocumentFileResult> | null> => {
      if (inFlightRef.current || unmountedRef.current) return null;
      const state = store.getState();
      if (state.revisionConflict !== null) {
        return { ok: false, message: 'This draft changed. Refresh before removing files.' };
      }
      if (state.uncertainOutcome !== null) {
        return { ok: false, message: state.uncertainOutcome };
      }
      const target = state.entries.find((entry) => entry.id === entryId);
      if (!target || !target.serverFileId) return null;
      if (!state.documentId || !state.revision) {
        return { ok: false, message: 'No server draft exists yet.' };
      }
      if (getPersistedEntries(state.entries).length <= 1) {
        return {
          ok: false,
          message: 'A draft must keep at least one PDF. Delete the draft to start over.',
        };
      }

      inFlightRef.current = true;
      const controller = new AbortController();
      controllerRef.current = controller;
      try {
        const result = await removeMutateAsync({
          documentId: state.documentId,
          fileId: target.serverFileId,
          expectedRevision: state.revision,
          confirmFieldRemoval: options.confirmFieldRemoval,
          csrfToken,
          signal: controller.signal,
        });
        if (controller.signal.aborted || unmountedRef.current) return null;
        store.getState().applyFileRemoval(entryId, result.revision, result.updatedAt);
        return { ok: true, data: result };
      } catch (error) {
        if (unmountedRef.current || controller.signal.aborted || isAbortError(error)) return null;
        if (error instanceof ApiError && error.code === 'REVISION_CONFLICT') {
          store.getState().markRevisionConflict(error.currentRevision);
        } else if (isUncertainOutcome(error)) {
          store
            .getState()
            .markUncertainOutcome(
              'Server confirmation for file removal was lost. Refresh the draft to reconcile state.',
            );
        }
        return { ok: false, message: mapFileRemovalErrorMessage(error) };
      } finally {
        if (controllerRef.current === controller) controllerRef.current = null;
        inFlightRef.current = false;
      }
    },
    [csrfToken, removeMutateAsync, store],
  );

  const cancelPending = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    inFlightRef.current = false;
  }, []);

  return {
    reorderFile,
    removeFile,
    cancelPending,
    isMutating: reorderMutation.isPending || removeMutation.isPending,
  };
}
