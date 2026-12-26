import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import type { RuntimeLimits } from '../../../api/configuration';
import { useNavigationGuard } from '../../../shared/hooks/useNavigationGuard';
import { LocalPdfCanvas } from '../../../shared/pdf/LocalPdfCanvas';
import { Button, Dialog, LoadingState, Notice, type UploadItem } from '../../../shared/ui';
import { checkFiles, totals, type LocalFile } from '../model/localDraft';
import { useLocalPdfImport } from '../model/useLocalPdfImport';
import { assessUploadExit, type ExitDecision } from '../model/uploadExitGuard';
import {
  computeReorderedServerFileIds,
  createUploadQueueStore,
  getLocalEntries,
  getPersistedEntries,
  type UploadQueueEntry,
} from '../model/uploadQueueStore';
import { useDocumentUploadMutations } from '../hooks/useDocumentUploadMutations';
import { useDocumentFileMutations } from '../hooks/useDocumentFileMutations';
import { useDocumentFilePreview } from '../hooks/useDocumentFilePreview';
import { DuplicatePdfDialog } from '../components/DuplicatePdfDialog';
import { LeaveUploadDialog } from '../components/LeaveUploadDialog';
import { UploadContent } from '../components/UploadContent';

export interface AttachedFieldRef {
  readonly id: string;
  readonly fileId: string;
  readonly pageId: string;
}

type PendingRemovalConfirmation = {
  entryId: string;
  name: string;
  affectedFieldIds: readonly string[];
};

type Props = {
  limits: RuntimeLimits | null;
  loadingLimits?: boolean;
  csrfToken: string;
  attachedFields?: readonly AttachedFieldRef[];
  onAttachedFieldsRemoved?: (removedFieldIds: readonly string[]) => void;
  onExit: () => void;
};

function findAffectedFieldIds(
  entry: UploadQueueEntry,
  attachedFields: readonly AttachedFieldRef[],
): string[] {
  if (!entry.serverFileId || attachedFields.length === 0) return [];
  const pageIds = new Set(entry.serverPages?.map((page) => page.id) ?? []);
  return attachedFields
    .filter((field) => field.fileId === entry.serverFileId || pageIds.has(field.pageId))
    .map((field) => field.id);
}

/** Protected UI-010 route connecting local PDF inspection with document upload, reorder and removal APIs. */
export function UploadDocumentsPage({
  limits,
  loadingLimits = false,
  csrfToken,
  attachedFields = [],
  onAttachedFieldsRemoved,
  onExit,
}: Props) {
  const [queueStore] = useState(createUploadQueueStore);
  const queue = useStore(queueStore);
  const engine = useLocalPdfImport();
  const uploads = useDocumentUploadMutations(queueStore, csrfToken);
  const fileMutations = useDocumentFileMutations(queueStore, csrfToken);
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [message, setMessage] = useState('');
  const [pendingRemoval, setPendingRemoval] = useState<PendingRemovalConfirmation | null>(null);
  const [pendingExit, setPendingExit] = useState<Extract<ExitDecision, { kind: 'confirm' }> | null>(
    null,
  );

  useEffect(() => () => queueStore.getState().reset(), [queueStore]);

  const hasConfirmedDraft = queue.documentId !== null && queue.revision !== null;
  const hasRevisionConflict = queue.revisionConflict !== null;
  const hasUncertainOutcome = queue.uncertainOutcome !== null;
  const blockedByServerSync = hasRevisionConflict || hasUncertainOutcome;
  const pendingUploads = queue.entries.filter(
    (entry) =>
      entry.state.kind === 'queued' ||
      entry.state.kind === 'uploading' ||
      entry.state.kind === 'processing',
  ).length;
  const queueBusy = engine.busy || uploads.isUploading || pendingUploads > 0;
  const mutationBusy = queueBusy || fileMutations.isMutating;

  const exitDecision = assessUploadExit({
    entries: queue.entries,
    hasConfirmedDraft,
    inspecting: engine.busy,
    uploading: uploads.isUploading,
    mutatingFiles: fileMutations.isMutating,
    hasRevisionConflict,
    currentRevision: queue.revisionConflict?.currentRevision ?? null,
    uncertainOutcome: queue.uncertainOutcome,
  });

  // Protect browser Back/Forward, in-app navigation and tab close/reload uniformly via useBlocker + beforeunload.
  const navigationGuard = useNavigationGuard({
    when: exitDecision.kind === 'confirm',
  });
  const activeExitDialog =
    pendingExit ??
    (navigationGuard.isBlocked && exitDecision.kind === 'confirm' ? exitDecision : null);

  // Derive display order from queue.entries so local files stay aligned with server-confirmed order.
  const filesById = new Map(files.map((file) => [file.id, file]));
  const currentEntry = queue.entries.find((entry) => entry.id === selected) ?? queue.entries[0];
  const localDocument = currentEntry ? engine.document(currentEntry.id) : undefined;
  const serverPreview = useDocumentFilePreview(
    !loadingLimits && !localDocument && queue.documentId && currentEntry?.serverFileId
      ? {
          documentId: queue.documentId,
          fileId: currentEntry.serverFileId,
          ...(limits ? { maxBytes: limits.maxPdfBytesPerRequest } : {}),
          maxPages: limits?.maxPdfPagesPerRequest ?? 50,
        }
      : null,
  );

  if (loadingLimits) return <LoadingState label="Loading upload limits…" />;

  const orderedFiles = queue.entries.flatMap((entry) => {
    const file = filesById.get(entry.id);
    return file ? [file] : [];
  });
  const current = currentEntry ? filesById.get(currentEntry.id) : orderedFiles[0];
  const count = totals(orderedFiles);
  const persistedEntries = getPersistedEntries(queue.entries);
  const pendingCount = (engine.busy ? 1 : 0) + pendingUploads;

  const items: UploadItem[] = queue.entries.map((entry) => ({
    id: entry.id,
    name: entry.name,
    format: 'PDF',
    details:
      entry.bytes + ' bytes' + (entry.pages === undefined ? '' : ' · ' + entry.pages + ' pages'),
    state: entry.state,
  }));

  const allUploaded =
    queue.entries.length > 0 && queue.entries.every((entry) => entry.state.kind === 'ready');
  const partiallyConfirmed =
    hasConfirmedDraft && exitDecision.kind === 'confirm' && !blockedByServerSync;

  function requestExit() {
    if (exitDecision.kind === 'allow') {
      navigationGuard.bypassAndRun(onExit);
      return;
    }
    setPendingExit(exitDecision);
  }

  function stayOnPage() {
    setPendingExit(null);
    navigationGuard.reset();
  }

  function discardAndLeave() {
    const wasBlocked = navigationGuard.isBlocked;
    setPendingExit(null);
    uploads.cancelAll();
    fileMutations.cancelPending();
    engine.clear();
    queueStore.getState().reset();
    if (wasBlocked) {
      navigationGuard.proceed();
    } else {
      navigationGuard.bypassAndRun(onExit);
    }
  }

  function retryFailedEntries() {
    setPendingExit(null);
    navigationGuard.reset();
    if (blockedByServerSync) {
      setMessage(queue.uncertainOutcome ?? 'This draft changed. Refresh before retrying uploads.');
      return;
    }
    const retryable = queueStore
      .getState()
      .entries.filter(
        (entry) =>
          entry.serverFileId === null &&
          (entry.state.kind === 'failed' || entry.state.kind === 'cancelled'),
      );
    for (const entry of retryable) {
      uploads.retryUpload(entry.id, setMessage);
    }
  }

  async function commitServerRemoval(
    entryId: string,
    confirmFieldRemoval: boolean,
    affectedFieldIds: readonly string[],
  ) {
    const outcome = await fileMutations.removeFile(entryId, { confirmFieldRemoval });
    if (!outcome) return;
    if (!outcome.ok) {
      setMessage(outcome.message);
      return;
    }
    engine.remove(entryId);
    setFiles((old) => old.filter((file) => file.id !== entryId));
    setPage(1);
    if (affectedFieldIds.length > 0) {
      onAttachedFieldsRemoved?.(affectedFieldIds);
    }
    setMessage('File removed from server draft.');
  }

  return (
    <>
      {hasRevisionConflict ? (
        <Notice
          tone="warning"
          title="Draft changed elsewhere"
          message={
            queue.revisionConflict?.currentRevision
              ? `Server is now at revision ${queue.revisionConflict.currentRevision}. Changes are paused to avoid overwriting newer edits.`
              : 'This draft changed on the server. Changes are paused to avoid overwriting newer edits.'
          }
        />
      ) : hasUncertainOutcome ? (
        <Notice
          tone="warning"
          title="Server state needs reconciliation"
          message={queue.uncertainOutcome ?? 'Refresh the draft before making further changes.'}
        />
      ) : partiallyConfirmed ? (
        <Notice
          tone="warning"
          title={`Draft partially saved (revision ${queue.revision})`}
          message="Some files or operations are not yet confirmed on the server. Complete or retry them before leaving."
        />
      ) : (
        <Notice
          tone={hasConfirmedDraft ? 'success' : 'info'}
          title={
            hasConfirmedDraft
              ? `Draft saved (revision ${queue.revision})`
              : 'Document API clients connected'
          }
          message={
            hasConfirmedDraft
              ? 'Server reorder (PR #206) and removal (PR #207) clients connected. Live execution requires controlled backend mounting.'
              : 'Files are inspected locally then posted to /api/v1/documents/uploads. Live execution requires controlled backend mounting.'
          }
        />
      )}
      {engine.busy && (
        <Button label="Cancel inspection" variant="secondary" onClick={engine.cancel} />
      )}
      {message && <p role="status">{message}</p>}
      <UploadContent
        limits={limits}
        items={items}
        acceptedTotals={{ files: orderedFiles.length, bytes: count.bytes, pages: count.pages }}
        pendingCount={pendingCount}
        controls={{
          page,
          pageCount: current?.pages ?? currentEntry?.serverPages?.length ?? 1,
          zoom,
          onPageChange: setPage,
          onZoomChange: setZoom,
          onFit: () => setZoom(100),
        }}
        preview={
          localDocument ? (
            <LocalPdfCanvas document={localDocument} pageNumber={page} zoom={zoom} />
          ) : serverPreview.state.kind === 'ready' ? (
            <LocalPdfCanvas document={serverPreview.state.document} pageNumber={page} zoom={zoom} />
          ) : serverPreview.state.kind === 'loading' ? (
            <LoadingState label="Loading PDF preview…" />
          ) : serverPreview.state.kind === 'error' ? (
            <>
              <Notice
                tone="error"
                title="Preview unavailable"
                message={serverPreview.state.message}
              />
              <Button label="Retry preview" variant="secondary" onClick={serverPreview.retry} />
            </>
          ) : null
        }
        busy={mutationBusy || blockedByServerSync}
        canContinue={
          !mutationBusy &&
          !blockedByServerSync &&
          limits !== null &&
          allUploaded &&
          hasConfirmedDraft &&
          !checkFiles(orderedFiles, limits)
        }
        onFiles={(selection) => {
          if (blockedByServerSync) {
            setMessage(
              queue.uncertainOutcome ?? 'This draft changed. Refresh before uploading more files.',
            );
            return;
          }
          void engine.admit(
            selection,
            orderedFiles,
            limits,
            (file, allowDuplicate, source) => {
              setFiles((old) => [...old, file]);
              setSelected(file.id);
              setPage(1);
              uploads.uploadFile({
                id: file.id,
                file: source,
                pages: file.pages,
                allowDuplicate,
                onStatus: setMessage,
              });
            },
            setMessage,
          );
        }}
        onCancel={(id) => uploads.cancelUpload(id)}
        onRetry={(id) => {
          if (blockedByServerSync) {
            setMessage(
              queue.uncertainOutcome ?? 'This draft changed. Refresh before retrying uploads.',
            );
            return;
          }
          uploads.retryUpload(id, setMessage);
        }}
        onPreview={(id) => {
          setSelected(id);
          setPage(1);
        }}
        onRemove={(id) => {
          const entry = queueStore.getState().entries.find((item) => item.id === id);
          if (!entry) return;
          if (entry.serverFileId === null) {
            uploads.removeUpload(id);
            engine.remove(id);
            setFiles((old) => old.filter((file) => file.id !== id));
            setPage(1);
            return;
          }
          if (mutationBusy) {
            setMessage('Wait for the current operation to finish before removing files.');
            return;
          }
          if (blockedByServerSync) {
            setMessage(
              queue.uncertainOutcome ?? 'This draft changed. Refresh before removing files.',
            );
            return;
          }
          if (persistedEntries.length <= 1) {
            setMessage('A draft must keep at least one PDF. Delete the draft to start over.');
            return;
          }
          const affectedFieldIds = findAffectedFieldIds(entry, attachedFields);
          if (affectedFieldIds.length > 0) {
            setPendingRemoval({ entryId: id, name: entry.name, affectedFieldIds });
            return;
          }
          void commitServerRemoval(id, false, []);
        }}
        onMove={(id, direction) => {
          const entry = queueStore.getState().entries.find((item) => item.id === id);
          if (!entry) return;
          if (entry.serverFileId === null) {
            queueStore.getState().moveLocal(id, direction);
            return;
          }
          if (mutationBusy) {
            setMessage('Wait for the current operation to finish before reordering files.');
            return;
          }
          if (blockedByServerSync) {
            setMessage(
              queue.uncertainOutcome ?? 'This draft changed. Refresh before reordering files.',
            );
            return;
          }
          void fileMutations.reorderFile(id, direction).then((outcome) => {
            if (!outcome) return;
            setMessage(outcome.ok ? 'File order saved.' : outcome.message);
          });
        }}
        isMoveAllowed={(id, direction) => {
          if (mutationBusy || blockedByServerSync) return false;
          const entry = queue.entries.find((item) => item.id === id);
          if (!entry) return false;
          if (entry.serverFileId !== null) {
            return computeReorderedServerFileIds(queue.entries, id, direction) !== null;
          }
          const local = getLocalEntries(queue.entries);
          const localIndex = local.findIndex((item) => item.id === id);
          return direction === 'up'
            ? localIndex > 0
            : localIndex >= 0 && localIndex < local.length - 1;
        }}
        onBack={requestExit}
        onSaveExit={requestExit}
        onContinue={() =>
          setMessage('Draft uploads confirmed. Recipients step integration pending.')
        }
      />
      <DuplicatePdfDialog name={engine.duplicateName} onDecision={engine.decideDuplicate} />
      <LeaveUploadDialog
        decision={activeExitDialog}
        canRetryFailed={
          Boolean(activeExitDialog && activeExitDialog.retryableCount > 0) &&
          !blockedByServerSync &&
          !mutationBusy
        }
        onStay={stayOnPage}
        onRetryFailed={retryFailedEntries}
        onDiscardAndLeave={discardAndLeave}
      />
      <Dialog
        title="Confirm file removal"
        open={pendingRemoval !== null}
        onClose={() => setPendingRemoval(null)}
        footer={
          <>
            <Button label="Keep" variant="secondary" onClick={() => setPendingRemoval(null)} />
            <Button
              label="Remove file"
              disabled={mutationBusy || blockedByServerSync}
              onClick={() => {
                if (!pendingRemoval) return;
                const target = pendingRemoval;
                setPendingRemoval(null);
                void commitServerRemoval(target.entryId, true, target.affectedFieldIds);
              }}
            />
          </>
        }
      >
        <p>
          {pendingRemoval?.affectedFieldIds.length ?? 0} assigned field(s) affected on{' '}
          {pendingRemoval?.name ?? 'this file'}.
        </p>
        <p>Removing the file also removes fields on its pages.</p>
      </Dialog>
    </>
  );
}
