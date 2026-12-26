import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import type { RuntimeLimitsSnapshot } from '../../../api/configuration';
import { LocalPdfCanvas } from '../../../shared/pdf/LocalPdfCanvas';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import { Button, Notice, type UploadItem } from '../../../shared/ui';
import type { CoreSpecimenProps } from '../../../shared/ui/specimens/CoreSpecimens';
import { checkFiles, totals, type LocalFile } from '../model/localDraft';
import { useLocalPdfImport } from '../model/useLocalPdfImport';
import { DuplicatePdfDialog } from './DuplicatePdfDialog';
import { UploadContent } from './UploadContent';

const snapshot: RuntimeLimitsSnapshot = {
  revision: '1',
  limits: {
    maxPdfBytesPerRequest: 25_000_000,
    maxPdfFilesPerRequest: 10,
    maxPdfPagesPerRequest: 50,
    maxRecipientsPerRequest: 10,
    maxUploadedMarkBytes: 2_000_000,
  },
};

function RealUpload() {
  const engine = useLocalPdfImport();
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [message, setMessage] = useState('');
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
        title="Local PDF engine candidate"
        message="Use synthetic test PDFs only. Files remain in browser memory; nothing is uploaded."
      />
      <p>
        Accepted: {files.length} files · {count.bytes} bytes · {count.pages} pages
      </p>
      {engine.busy && (
        <Button label="Cancel inspection" variant="secondary" onClick={engine.cancel} />
      )}
      {message && <p role="status">{message}</p>}
      <UploadContent
        limits={snapshot.limits}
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
        canContinue={!engine.busy && !checkFiles(files, snapshot.limits)}
        onFiles={(selection) => {
          void engine.admit(
            selection,
            files,
            snapshot.limits,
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
        onBack={() => setMessage('Local PDF preview only.')}
        onSaveExit={() => setMessage('No server draft was saved.')}
        onContinue={() => setMessage('Local PDF admission complete. Connected geometry pending.')}
      />
      <DuplicatePdfDialog name={engine.duplicateName} onDecision={engine.decideDuplicate} />
    </>
  );
}

function RealUploadPreview({ preset, density }: CoreSpecimenProps) {
  return (
    <ThemeScope
      mode="preview"
      selection={{
        kind: 'custom',
        preset,
        editable: { ...getPresetEditableTheme(preset), density },
      }}
    >
      <RealUpload />
    </ThemeScope>
  );
}

const meta = {
  title: 'Screens/Local PDF engine',
  component: RealUploadPreview,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof RealUploadPreview>;

export default meta;
type Story = StoryObj<typeof meta>;
export const LocalFiles: Story = {};
