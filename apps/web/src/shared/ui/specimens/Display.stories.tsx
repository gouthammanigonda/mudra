import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import { Button, Card, StatusIndicator, SummaryCard, Typography } from '../index';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

export function DisplaySpecimens({ preset, density }: CoreSpecimenProps) {
  const [selection, setSelection] = useState('None');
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
          Cards and status
        </Typography>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-16 Cards
          </Typography>
          <Card title="Document details" headingAs="h3">
            <Typography as="p" role="body">
              Title, activity and recipient status.
            </Typography>
            <Button
              variant="secondary"
              label="View details"
              onClick={() => setSelection('Details')}
            />
          </Card>
          <Card title="Make your mark." headingAs="h3" variant="emphasis">
            <Typography as="p" role="body">
              Prepare your next request.
            </Typography>
          </Card>
          <SummaryCard
            label="Action required"
            value={2}
            emphasis
            onSelect={() => setSelection('Action required')}
          />
          <SummaryCard label="Drafts" value={5} onSelect={() => setSelection('Drafts')} />
          <SummaryCard
            label="Unavailable summary"
            value={0}
            disabled
            onSelect={() => setSelection('Unavailable')}
          />
          <p role="status">Selected: {selection}</p>
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-17 Status indicators
          </Typography>
          <Typography as="h3" role="card-title">
            Document lifecycle
          </Typography>
          <div className="mudra-specimen-row">
            <StatusIndicator label="Draft" />
            <StatusIndicator label="Awaiting" tone="warning" />
            <StatusIndicator label="Partially signed" tone="info" />
            <StatusIndicator label="Finalizing" tone="info" />
            <StatusIndicator label="Completed" tone="success" icon="check" />
            <StatusIndicator label="Cancelled" tone="error" />
            <StatusIndicator label="Expired" tone="warning" />
            <StatusIndicator label="Finalization failed" tone="error" />
          </div>
          <Typography as="h3" role="card-title">
            Recipient progress
          </Typography>
          <StatusIndicator label="Signed" tone="success" icon="check" />
          <Typography as="h3" role="card-title">
            Delivery
          </Typography>
          <StatusIndicator label="Delivery failed" tone="error" />
        </section>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Display/Cards and status',
  component: DisplaySpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof DisplaySpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
