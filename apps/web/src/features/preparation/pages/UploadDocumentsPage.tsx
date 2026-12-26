import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import type { RuntimeLimits } from '../../../api/configuration';
import { LocalPdfCanvas } from '../../../shared/pdf/LocalPdfCanvas';
import { Button, LoadingState, Notice, type UploadItem } from '../../../shared/ui';
import { checkFiles, totals, type LocalFile } from '../model/localDraft';
import { useLocalPdfImport } from '../model/useLocalPdfImport';
import { createUploadQueueStore } from '../model/uploadQueueStore';
import { useDocumentUploadMutations } from '../hooks/useDocumentUploadMutations';
import { DuplicatePdfDialog } from '../components/DuplicatePdfDialog';
import { UploadContent } from '../components/UploadContent';

type Props = {
  limits: RuntimeLimits | null;
  loadingLimits?: boolean;
  csrfToken: string;
  onExit: () => void;
};

/** Protected UI-010 route connecting local PDF inspection with real upload mutations. */
export function UploadDocumentsPage({ limits, loadingLimits = false, csrfToken, onExit }: Props) {
  const [queueStore] = useState(createUploadQueueStore);
  const queue = useStore(queueStore);
  const engine = useLocalPdfImport();
  const uploads = useDocumentUploadMutations(queueStore, csrfToken);
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [message, setMessage] = useState('');

  useEffect(() => () => queueStore.getState().reset(), [queueStore]);

  if (loadingLimits) return <LoadingState label="Loading upload limits…" />;

  const current = files.find((file) => file.id === selected) ?? files[0];
  const document = current ? engine.document(current.id) : undefined;
  const count = totals(files);
  const pendingUploads = queue.entries.filter(
    (entry) =>
      entry.state.kind === 'queued' ||
      entry.state.kind === 'uploading' ||
      entry.state.kind === 'processing',
  ).length;
  const queueBusy = engine.busy || uploads.isUploading || pendingUploads > 0;
  const pendingCount = (engine.busy ? 1 : 0) + pendingUploads;

  const items: UploadItem[] = queue.entries.map((entry) => ({
    id: entry.id,
    name: entry.name,
    format: 'PDF',
    details:
      entry.bytes + ' bytes' + (entry.pages === undefined ? '' : ' · ' + entry.pages + ' pages'),
    state: entry.state,
  }));

  const hasConfirmedDraft = queue.documentId !== null && queue.revision !== null;
  const allUploaded =
    queue.entries.length > 0 && queue.entries.every((entry) => entry.state.kind === 'ready');

  return (
    <>
      <Notice
        tone={hasConfirmedDraft ? 'success' : 'info'}
        title={
          hasConfirmedDraft
            ? `Draft saved (revision ${queue.revision})`
            : 'Real upload API client connected'
        }
        message={
          hasConfirmedDraft
            ? 'Files confirmed by server. Reorder/removal API integration follows backend PRs #206–#208.'
            : 'Files are inspected locally then posted to /api/v1/documents/uploads. Server draft requires controlled upload mounting.'
        }
      />
      {engine.busy && (
        <Button label="Cancel inspection" variant="secondary" onClick={engine.cancel} />
      )}
      {message && <p role="status">{message}</p>}
      <UploadContent
        limits={limits}
        items={items}
        acceptedTotals={{ files: files.length, bytes: count.bytes, pages: count.pages }}
        pendingCount={pendingCount}
        controls={{
          page,
          pageCount: current?.pages ?? 1,
          zoom,
          onPageChange: setPage,
          onZoomChange: setZoom,
          onFit: () => setZoom(100),
        }}
        preview={
          document ? <LocalPdfCanvas document={document} pageNumber={page} zoom={zoom} /> : null
        }
        busy={queueBusy}
        canContinue={
          !queueBusy &&
          limits !== null &&
          allUploaded &&
          hasConfirmedDraft &&
          !checkFiles(files, limits)
        }
        onFiles={(selection) => {
          void engine.admit(
            selection,
            files,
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
        onCancel={(id) => {
          if (engine.busy) engine.cancel();
          uploads.cancelUpload(id);
        }}
        onRetry={(id) => uploads.retryUpload(id, setMessage)}
        onPreview={(id) => {
          setSelected(id);
          setPage(1);
        }}
        onRemove={(id) => {
          const entry = queueStore.getState().entries.find((item) => item.id === id);
          uploads.removeUpload(id);
          engine.remove(id);
          setFiles((old) => old.filter((file) => file.id !== id));
          setPage(1);
          if (entry?.serverFileId) {
            setMessage('Removed from local view only. Server file removal awaits backend PR #207.');
          }
        }}
        onMove={(id, direction) => {
          if (queueBusy) return;
          queueStore.getState().move(id, direction);
          setFiles((old) => {
            const index = old.findIndex((file) => file.id === id);
            const target = index + (direction === 'up' ? -1 : 1);
            const next = [...old];
            const first = next[index];
            const second = next[target];
            if (!first || !second) return old;
            next[index] = second;
            next[target] = first;
            return next;
          });
          if (hasConfirmedDraft) {
            setMessage('Reordered in local view only. Server reorder awaits backend PR #206.');
          }
        }}
        onBack={onExit}
        onSaveExit={() => {
          setMessage(
            hasConfirmedDraft
              ? 'Draft saved on server.'
              : 'No server draft confirmed yet. Leaving discards local queue.',
          );
          onExit();
        }}
        onContinue={() =>
          setMessage('Draft uploads confirmed. Recipients step integration pending.')
        }
      />
      <DuplicatePdfDialog name={engine.duplicateName} onDecision={engine.decideDuplicate} />
    </>
  );
}
