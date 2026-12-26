import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import '../../../shared/pdf/pdf-specimens.scss';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import type { UploadItem } from '../../../shared/ui';
import type { CoreSpecimenProps } from '../../../shared/ui/specimens/CoreSpecimens';
import { UploadContent } from './UploadContent';

type Scenario = 'ready' | 'empty' | 'transfers' | 'unavailable';
type Props = CoreSpecimenProps & { scenario: Scenario };

// These values and names are fixtures only, never an API failure fallback.
const fixtureLimits = {
  maxPdfBytesPerRequest: 25_000_000,
  maxPdfFilesPerRequest: 10,
  maxPdfPagesPerRequest: 50,
};

const readyItems: UploadItem[] = [
  {
    id: 'agreement',
    name: 'Service agreement.pdf',
    format: 'PDF',
    details: '2.4 MB · 2 pages',
    state: { kind: 'ready' },
  },
  {
    id: 'schedule',
    name: 'Schedule.pdf',
    format: 'PDF',
    details: '1.2 MB · 1 page',
    state: { kind: 'ready' },
  },
];

const transfers: UploadItem[] = [
  {
    id: 'uploading',
    name: 'Uploading sample.pdf',
    format: 'PDF',
    state: { kind: 'uploading', progress: 45 },
  },
  {
    id: 'failed',
    name: 'Failed sample.pdf',
    format: 'PDF',
    state: { kind: 'failed', message: 'Sample transfer failed.' },
  },
  ...readyItems,
];

function UploadExample({ scenario }: { scenario: Scenario }) {
  const initialItems: UploadItem[] = [];
  if (scenario === 'ready') initialItems.push(...readyItems);
  if (scenario === 'transfers') initialItems.push(...transfers);
  const [items, setItems] = useState<UploadItem[]>(initialItems);
  const [selected, setSelected] = useState('agreement');
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [action, setAction] = useState('None');
  const selectedItem =
    items.find((item) => item.id === selected && item.state.kind === 'ready') ??
    items.find((item) => item.state.kind === 'ready');

  function changeState(id: string, state: UploadItem['state']) {
    setItems((old) => old.map((item) => (item.id === id ? { ...item, state } : item)));
  }

  return (
    <>
      <p>Preview only. Use synthetic files; no file bytes are read, uploaded or retained.</p>
      <UploadContent
        limits={scenario === 'unavailable' ? null : fixtureLimits}
        items={items}
        controls={{
          page,
          pageCount: selectedItem?.id === 'agreement' ? 2 : 1,
          zoom,
          onPageChange: setPage,
          onZoomChange: setZoom,
          onFit: () => setZoom(100),
        }}
        preview={
          <div className="mudra-sample-paper" data-zoom={zoom}>
            <strong>SAMPLE PDF</strong>
            <p>{selectedItem?.name}</p>
            <p>Synthetic page {page}</p>
            <div className="mudra-sample-lines" aria-hidden="true" />
          </div>
        }
        canContinue
        onFiles={(files) => {
          const count = Math.min(files.length, fixtureLimits.maxPdfFilesPerRequest - items.length);
          const added: UploadItem[] = Array.from({ length: count }, (_, index) => ({
            id: crypto.randomUUID(),
            name: 'Selected sample ' + (items.length + index + 1) + '.pdf',
            format: 'PDF',
            state: { kind: 'queued' },
          }));
          setItems((old) => [...old, ...added]);
          setAction('Sample files selected; no validation or transfer performed');
        }}
        onCancel={(id) => changeState(id, { kind: 'cancelled' })}
        onRetry={(id) => changeState(id, { kind: 'uploading', progress: 0 })}
        onPreview={(id) => {
          setSelected(id);
          setPage(1);
        }}
        onRemove={(id) => {
          setItems((old) => old.filter((item) => item.id !== id));
          setPage(1);
        }}
        onMove={(id, direction) => {
          setItems((old) => {
            const next = [...old];
            const index = next.findIndex((item) => item.id === id);
            const target = index + (direction === 'up' ? -1 : 1);
            const item = next[index];
            const swap = next[target];
            if (!item || !swap) return old;
            next[index] = swap;
            next[target] = item;
            return next;
          });
        }}
        onBack={() => setAction('Back')}
        onSaveExit={() => setAction('Save & exit requested; no draft saved')}
        onContinue={() => setAction('Add recipients')}
      />
      <p role="status">Preview action: {action}</p>
    </>
  );
}

function UploadPreview({ preset, density, scenario }: Props) {
  return (
    <ThemeScope
      mode="preview"
      selection={{
        kind: 'custom',
        preset,
        editable: { ...getPresetEditableTheme(preset), density },
      }}
    >
      <UploadExample key={scenario} scenario={scenario} />
    </ThemeScope>
  );
}

const scenarios = ['ready', 'empty', 'transfers', 'unavailable'];
const meta = {
  title: 'Screens/UI-010 Upload PDFs',
  component: UploadPreview,
  args: { preset: 'Light', density: 'Default', scenario: 'ready' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
    scenario: { control: 'select', options: scenarios },
  },
} satisfies Meta<typeof UploadPreview>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Ready: Story = {};
export const Empty: Story = { args: { scenario: 'empty' } };
export const Transfers: Story = { args: { scenario: 'transfers' } };
export const Unavailable: Story = { args: { scenario: 'unavailable' } };
