import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { ApiError } from '../../../api/ApiError';
import {
  addDocumentFileUpload,
  createDocumentUpload,
  createUploadIdempotencyKey,
  mapUploadErrorMessage,
  type AdditionalUploadInput,
  type InitialUploadInput,
  type UploadDocumentResult,
} from '../../../api/documents';
import type { UploadQueueEntry, UploadQueueStore } from '../model/uploadQueueStore';

type UploadOptions = {
  id: string;
  file: File;
  pages?: number;
  allowDuplicate: boolean;
  onStatus?: (message: string) => void;
};

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/** Coordinates serialized upload mutations with a transient per-session queue store. */
export function useDocumentUploadMutations(store: UploadQueueStore, csrfToken: string) {
  const controllers = useRef(new Map<string, AbortController>());
  const statusHandlers = useRef(new Map<string, (message: string) => void>());
  const activeId = useRef<string | null>(null);
  const unmounted = useRef(false);

  const initialMutation = useMutation<UploadDocumentResult, unknown, InitialUploadInput>({
    mutationKey: ['documents', 'upload', 'initial'],
    mutationFn: (variables) => createDocumentUpload(variables),
    retry: false,
    gcTime: 0,
  });

  const additionalMutation = useMutation<UploadDocumentResult, unknown, AdditionalUploadInput>({
    mutationKey: ['documents', 'upload', 'additional'],
    mutationFn: (variables) => addDocumentFileUpload(variables),
    retry: false,
    gcTime: 0,
  });

  const initialMutateAsync = initialMutation.mutateAsync;
  const additionalMutateAsync = additionalMutation.mutateAsync;

  useEffect(() => {
    unmounted.current = false;
    const activeControllers = controllers.current;
    const handlers = statusHandlers.current;
    return () => {
      unmounted.current = true;
      for (const controller of activeControllers.values()) controller.abort();
      activeControllers.clear();
      handlers.clear();
      activeId.current = null;
    };
  }, []);

  const drain = useCallback(async () => {
    // Serialize uploads so multi-file selections create one draft and send fresh expectedRevision values.
    if (activeId.current !== null || unmounted.current || store.getState().revisionConflict) return;
    while (!unmounted.current && !store.getState().revisionConflict) {
      const next = store
        .getState()
        .entries.find((entry) => entry.state.kind === 'queued' && entry.file !== null);
      if (!next || !next.file) break;

      activeId.current = next.id;
      const onStatus = statusHandlers.current.get(next.id);
      const controller = new AbortController();
      controllers.current.set(next.id, controller);
      const { documentId, revision } = store.getState();
      store.getState().markUploading(next.id);

      const onProgress = (percent: number | undefined) => {
        if (controller.signal.aborted || unmounted.current) return;
        if (percent === 100) {
          store.getState().markProcessing(next.id);
        } else {
          store.getState().setProgress(next.id, percent);
        }
      };

      let shouldStop = false;
      try {
        const result =
          documentId && revision
            ? await additionalMutateAsync({
                documentId,
                expectedRevision: revision,
                file: next.file,
                allowDuplicate: next.allowDuplicate,
                csrfToken,
                idempotencyKey: next.idempotencyKey,
                signal: controller.signal,
                onProgress,
              })
            : await initialMutateAsync({
                file: next.file,
                allowDuplicate: next.allowDuplicate,
                csrfToken,
                idempotencyKey: next.idempotencyKey,
                signal: controller.signal,
                onProgress,
              });
        if (controller.signal.aborted || unmounted.current) return;
        store
          .getState()
          .markReady(
            next.id,
            result.documentId,
            result.revision,
            result.file.id,
            result.file.pages,
          );
        statusHandlers.current.delete(next.id);
        onStatus?.(
          result.duplicateWarning
            ? 'Uploaded as a separate copy of an existing PDF.'
            : 'Uploaded to server draft.',
        );
      } catch (error) {
        if (unmounted.current) return;
        if (controller.signal.aborted || isAbortError(error)) {
          store.getState().markCancelled(next.id);
          onStatus?.('Upload cancelled.');
        } else {
          const message = mapUploadErrorMessage(error);
          const isRevisionConflict =
            error instanceof ApiError && error.code === 'REVISION_CONFLICT';
          if (isRevisionConflict) {
            store.getState().markRevisionConflict(error.currentRevision);
            shouldStop = true;
          }
          const regenerate = error instanceof ApiError && error.code === 'IDEMPOTENCY_CONFLICT';
          store
            .getState()
            .markFailed(
              next.id,
              message,
              regenerate ? { newIdempotencyKey: createUploadIdempotencyKey() } : undefined,
            );
          onStatus?.(message);
        }
        // Pause queued files if no draft exists yet so file #2 cannot silently become file #1.
        if (store.getState().documentId === null) shouldStop = true;
      } finally {
        if (controllers.current.get(next.id) === controller) {
          controllers.current.delete(next.id);
        }
        if (activeId.current === next.id) {
          activeId.current = null;
        }
      }
      if (shouldStop) break;
    }
  }, [additionalMutateAsync, csrfToken, initialMutateAsync, store]);

  const uploadFile = useCallback(
    (options: UploadOptions) => {
      const idempotencyKey = createUploadIdempotencyKey();
      if (options.onStatus) statusHandlers.current.set(options.id, options.onStatus);
      store.getState().enqueue({
        id: options.id,
        name: options.file.name,
        bytes: options.file.size,
        ...(options.pages === undefined ? {} : { pages: options.pages }),
        allowDuplicate: options.allowDuplicate,
        idempotencyKey,
        file: options.file,
      });
      void drain();
    },
    [drain, store],
  );

  const cancelUpload = useCallback(
    (id: string) => {
      const controller = controllers.current.get(id);
      if (controller) {
        controller.abort();
      } else {
        store.getState().markCancelled(id);
      }
    },
    [store],
  );

  const retryUpload = useCallback(
    (id: string, onStatus?: (message: string) => void) => {
      if (onStatus) statusHandlers.current.set(id, onStatus);
      const entry: UploadQueueEntry | undefined = store.getState().prepareRetry(id);
      if (entry) void drain();
    },
    [drain, store],
  );

  const removeUpload = useCallback(
    (id: string) => {
      const controller = controllers.current.get(id);
      if (controller) {
        controller.abort();
        controllers.current.delete(id);
      }
      statusHandlers.current.delete(id);
      store.getState().remove(id);
      if (activeId.current === null) void drain();
    },
    [drain, store],
  );

  const cancelAll = useCallback(() => {
    for (const entry of store.getState().entries) {
      if (
        entry.state.kind === 'queued' ||
        entry.state.kind === 'uploading' ||
        entry.state.kind === 'processing'
      ) {
        store.getState().markCancelled(entry.id);
      }
    }
    for (const controller of controllers.current.values()) controller.abort();
    controllers.current.clear();
    statusHandlers.current.clear();
    activeId.current = null;
  }, [store]);

  return {
    uploadFile,
    cancelUpload,
    cancelAll,
    retryUpload,
    removeUpload,
    isUploading: initialMutation.isPending || additionalMutation.isPending,
  };
}
