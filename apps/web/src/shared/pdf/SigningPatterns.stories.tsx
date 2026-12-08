import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../theme/ThemeScope';
import { Sheet, Typography } from '../ui';
import type { CoreSpecimenProps } from '../ui/specimens/CoreSpecimens';
import '../ui/specimens/specimens.scss';
import { MarkCreation, type MarkInk, type MarkMode, type MarkStyle } from './MarkCreation';
import { SigningNavigator, type SigningField } from './SigningNavigator';
import { SigningReview, SubmissionStatus } from './SigningReview';

const fields: readonly SigningField[] = [
  { id: 'name', label: 'Name', pageLabel: 'Page 1', required: true, state: 'complete' },
  { id: 'text', label: 'Text', pageLabel: 'Page 1', required: false, state: 'empty' },
  { id: 'sign', label: 'Signature', pageLabel: 'Page 2', required: true, state: 'empty' },
];

export function SigningPatterns({ preset, density }: CoreSpecimenProps) {
  const [currentId, setCurrentId] = useState('name');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mode, setMode] = useState<MarkMode>('type');
  const [text, setText] = useState('');
  const [style, setStyle] = useState<MarkStyle>('Allura');
  const [ink, setInk] = useState<MarkInk>('black');
  const [message, setMessage] = useState('');

  function selectField(id: string) {
    setCurrentId(id);
    setSheetOpen(false);
    setMessage('Field requested: ' + id);
  }

  const navigatorProps = {
    fields,
    currentId,
    onSelect: selectField,
    onReview: () => setMessage('Review requested'),
  };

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
          Signing presentation patterns
        </Typography>
        <p>Synthetic states only. No signature creation, upload or submission.</p>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-31 Field navigator
          </Typography>
          <SigningNavigator {...navigatorProps} onOpenFields={() => setSheetOpen(true)} />
          <Sheet title="Your fields" open={sheetOpen} onClose={() => setSheetOpen(false)}>
            <SigningNavigator {...navigatorProps} />
          </Sheet>
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-32 Mark creation
          </Typography>
          <MarkCreation
            kind="signature"
            mode={mode}
            text={text}
            style={style}
            ink={ink}
            drawSurface={<p>Drawing surface specimen — drawing is not implemented.</p>}
            preview={<span>{text || 'No mark'} (sample preview)</span>}
            savedPreview={<span>Example saved mark</span>}
            canApply={mode === 'type' && Boolean(text.trim())}
            emptyMatchingCount={2}
            onModeChange={setMode}
            onTextChange={setText}
            onStyleChange={setStyle}
            onInkChange={setInk}
            onFiles={() => setMessage('File selection requested')}
            onClear={() => setText('')}
            onCancel={() => setMessage('Cancel requested')}
            onApply={() => setMessage('Apply requested')}
            onUseExisting={() => setMessage('Existing mark requested')}
            onApplyAllRequest={() => setMessage('Apply to all confirmation requested')}
          />
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-33 Review and submission
          </Typography>
          <SigningReview
            mode="sign"
            items={[
              { id: 'name', label: 'Name', value: 'Alex Morgan' },
              { id: 'sign', label: 'Signature', value: 'Empty', issue: 'Required field' },
            ]}
            canFinish
            onEdit={selectField}
            onBack={() => setMessage('Back requested')}
            onFinish={() => setMessage('Finish requested')}
          />
          <SigningReview
            mode="sign"
            items={[{ id: 'name', label: 'Name', value: 'Alex Morgan' }]}
            canFinish
            onEdit={selectField}
            onBack={() => setMessage('Back requested')}
            onFinish={() => setMessage('Finish requested')}
          />
          <SubmissionStatus state="waiting" onRefresh={() => setMessage('Refresh requested')} />
          <SubmissionStatus state="finalizing" />
          <SubmissionStatus state="unavailable" />
          <SubmissionStatus
            state="completed"
            onViewFinal={() => setMessage('View requested')}
            onDownloadFinal={() => setMessage('Download requested')}
          />
        </section>
        <p role="status">{message}</p>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'PDF/Signing presentation',
  component: SigningPatterns,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof SigningPatterns>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
