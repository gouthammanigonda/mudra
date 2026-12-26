import { useState } from 'react';
import type { RuntimeLimits } from '../../../api/configuration';
import { LocalPdfCanvas } from '../../../shared/pdf/LocalPdfCanvas';
import { Button, LoadingState, Notice, type UploadItem } from '../../../shared/ui';
import { checkFiles, totals, type LocalFile } from '../model/localDraft';
import { useLocalPdfImport } from '../model/useLocalPdfImport';
import { DuplicatePdfDialog } from '../components/DuplicatePdfDialog';
import { UploadContent } from '../components/UploadContent';

type Props = {
  limits: RuntimeLimits | null;
  loadingLimits?: boolean;
  onExit: () => void;
};

/** Protected UI-010 route reusing the local PDF engine and shared upload screen. */
export function UploadDocumentsPage({ limits, loadingLimits = false, onExit }: Props) {
  const engine = useLocalPdfImport();
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [message, setMessage] = useState('');

  if (loadingLimits) return <LoadingState label="Loading upload limits…" />;

  const current = files.find((file) => file.id === selected) ?? files[0];
  const document = current ? engine.document(current.id) : undefined;
  const count = totals(files);
  const items: UploadItem[] = files.map((file) => ({
    id: file.id,
    name: file.name,
    format: 'PDF',
    details: file.bytes + ' bytes · ' + file.pages + ' pages',
    state: { kind: 'ready' },
  }));

  return (
    <>
      <Notice
        tone="info"
        title="Server upload API integration pending"
        message="Files are validated and previewed locally in browser memory only. Server draft persistence is not mounted yet."
      />
      {engine.busy && (
        <Button label="Cancel inspection" variant="secondary" onClick={engine.cancel} />
      )}
      {message && <p role="status">{message}</p>}
      <UploadContent
        limits={limits}
        items={items}
        acceptedTotals={{ files: files.length, bytes: count.bytes, pages: count.pages }}
        pendingCount={engine.busy ? 1 : 0}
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
        busy={engine.busy}
        canContinue={!engine.busy && limits !== null && !checkFiles(files, limits)}
        onFiles={(selection) => {
          void engine.admit(
            selection,
            files,
            limits,
            (file) => {
              setFiles((old) => [...old, file]);
              setSelected(file.id);
              setPage(1);
            },
            setMessage,
          );
        }}
        onCancel={engine.cancel}
        onRetry={() => undefined}
        onPreview={(id) => {
          setSelected(id);
          setPage(1);
        }}
        onRemove={(id) => {
          if (engine.busy) return;
          engine.remove(id);
          setFiles((old) => old.filter((file) => file.id !== id));
          setPage(1);
        }}
        onMove={(id, direction) => {
          if (engine.busy) return;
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
        }}
        onBack={onExit}
        onSaveExit={() => {
          setMessage('Server draft persistence is pending backend API integration.');
          onExit();
        }}
        onContinue={() =>
          setMessage(
            'Files validated locally. Server upload and Recipients step integration pending.',
          )
        }
      />
      <DuplicatePdfDialog name={engine.duplicateName} onDecision={engine.decideDuplicate} />
    </>
  );
}
