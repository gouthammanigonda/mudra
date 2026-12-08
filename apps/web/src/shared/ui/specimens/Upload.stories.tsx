import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import { Dropzone, Typography, UploadRow, type UploadItem } from '../index';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

const initial: UploadItem[] = [
  { id: '1', name: 'Agreement.pdf', format: 'PDF', state: { kind: 'ready' } },
  { id: '2', name: 'Contract.pdf', format: 'PDF', state: { kind: 'uploading', progress: 65 } },
  { id: '3', name: 'Appendix.pdf', format: 'PDF', state: { kind: 'ready' } },
  {
    id: '4',
    name: 'Unreadable.pdf',
    format: 'PDF',
    state: { kind: 'failed', message: 'Try uploading the file again.' },
  },
];

export function UploadSpecimens({ preset, density }: CoreSpecimenProps) {
  const [items, setItems] = useState(initial);
  const [message, setMessage] = useState('');
  const [chosen, setChosen] = useState('None');

  function update(id: string, state: UploadItem['state']) {
    setItems((old) => old.map((item) => (item.id === id ? { ...item, state } : item)));
  }

  function move(id: string, direction: 'up' | 'down') {
    setItems((old) => {
      const next = [...old];
      const index = next.findIndex((item) => item.id === id);
      const target = index + (direction === 'up' ? -1 : 1);
      const a = next[index];
      const b = next[target];
      if (!a || !b) return old;
      next[index] = b;
      next[target] = a;
      return next;
    });
    setMessage('File order changed.');
  }

  return (
    <ThemeScope
      mode="preview"
      selection={{
        kind: 'custom',
        preset,
        editable: { ...getPresetEditableTheme(preset), density },
      }}
    >
      <main className="mudra-specimens">
        <Typography as="h1" role="page-title">
          Upload components
        </Typography>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-24 File selection
          </Typography>
          <Dropzone
            title="Drop PDFs here"
            description="Up to 10 files · 25 MB total · 50 pages"
            chooseLabel="Choose PDFs"
            accept="application/pdf"
            multiple
            onFiles={(files) => setChosen(files.map((file) => file.name).join(', '))}
          />
          <Dropzone
            title="Upload signature"
            description="PNG or JPEG · 2 MB maximum"
            chooseLabel="Choose signature image"
            accept="image/png,image/jpeg"
            onFiles={(files) => setChosen(files.map((file) => file.name).join(', '))}
          />
          <Dropzone
            title="Import theme"
            description="JSON · 100 KB maximum"
            chooseLabel="Choose theme JSON"
            accept=".json,application/json"
            onFiles={(files) => setChosen(files.map((file) => file.name).join(', '))}
          />
          <Dropzone
            title="Upload unavailable"
            description="This example is disabled."
            chooseLabel="Choose unavailable file"
            accept="application/pdf"
            disabled
            onFiles={() => setChosen('Unexpected selection')}
          />
          <p role="status">Selected: {chosen}</p>
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-24 Upload states
          </Typography>
          {items.map((item, index) => (
            <UploadRow
              key={item.id}
              item={item}
              onCancel={(id) => update(id, { kind: 'cancelled' })}
              onRetry={(id) => update(id, { kind: 'queued' })}
              onPreview={() => setMessage('Preview requested: ' + item.name)}
              onRemove={(id) => setItems((old) => old.filter((file) => file.id !== id))}
              onMove={move}
              canMoveUp={index > 0}
              canMoveDown={index < items.length - 1}
            />
          ))}
          <p aria-live="polite">{message}</p>
        </section>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Documents/Upload',
  component: UploadSpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof UploadSpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
