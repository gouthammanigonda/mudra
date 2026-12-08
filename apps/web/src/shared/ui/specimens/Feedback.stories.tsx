import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import {
  Button,
  ContentState,
  LoadingState,
  Notice,
  Toast,
  Typography,
  type ToastMessage,
} from '../index';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

export function FeedbackSpecimens({ preset, density }: CoreSpecimenProps) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [retried, setRetried] = useState(false);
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
          Feedback and states
        </Typography>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-22 Feedback
          </Typography>
          <Notice tone="success" title="Saved" message="Your changes have been saved." />
          <Notice tone="warning" title="Review required" message="One required field is missing." />
          <Notice tone="error" title="Upload failed" message="Try uploading the file again." />
          <Notice tone="info" title="Finalizing" message="Your PDF is being prepared." />
          <Button
            label="Show saved toast"
            onClick={() =>
              setToast({ tone: 'success', title: 'Saved toast', message: 'Draft saved.' })
            }
          />
          <Button
            label="Show error toast"
            onClick={() =>
              setToast({ tone: 'error', title: 'Error toast', message: 'Could not save.' })
            }
          />
          <Toast message={toast} onDismiss={() => setToast(null)} />
          <Button label="Save" pendingLabel="Saving..." />
          <LoadingState label="Loading documents" />
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-23 Content states
          </Typography>
          <ContentState
            kind="empty"
            title="No documents yet"
            message="Create your first request."
            action={{
              label: 'New document',
              onSelect: () =>
                setToast({ tone: 'info', title: 'New document', message: 'Sample action.' }),
            }}
          />
          <ContentState
            kind="no-match"
            title="No matching documents"
            message="Try changing your filters."
          />
          <ContentState
            kind="unavailable"
            title="Link expired"
            message="Ask the document owner for a new link."
          />
          <ContentState
            kind="error"
            title="Could not load"
            message="Please try again."
            action={{ label: 'Retry', onSelect: () => setRetried(true) }}
          />
          <ContentState
            kind="conflict"
            title="Changes conflict"
            message="Review the latest version before continuing."
          />
          {retried && <p>Retry requested.</p>}
        </section>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Feedback/States',
  component: FeedbackSpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof FeedbackSpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
