import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import { Typography } from '../../../shared/ui';
import type { CoreSpecimenProps } from '../../../shared/ui/specimens/CoreSpecimens';
import '../../../shared/ui/specimens/specimens.scss';
import {
  ActivityTimeline,
  DashboardSummary,
  RecipientEditor,
  RecipientProgress,
  type RecipientDraft,
} from './DocumentPatterns';

export function DocumentPatterns({ preset, density }: CoreSpecimenProps) {
  const [recipient, setRecipient] = useState<RecipientDraft>({
    id: 'sample',
    name: 'Alex Morgan',
    email: 'alex@example.com',
    role: 'signer',
  });
  const [message, setMessage] = useState('');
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
          Document patterns
        </Typography>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-25 Recipients
          </Typography>
          <RecipientEditor
            recipient={recipient}
            label="Recipient 1"
            assignment="No assigned fields"
            onNameChange={(name) => setRecipient((old) => ({ ...old, name }))}
            onEmailChange={(email) => setRecipient((old) => ({ ...old, email }))}
            onRoleRequest={(role) => setRecipient((old) => ({ ...old, role }))}
            onRemoveRequest={() => setMessage('Removal requested; feature confirmation required.')}
          />
          <RecipientProgress
            name="Alex Morgan"
            email="alex@example.com"
            role="signer"
            progress="Pending"
            delivery="Delivery failed"
            deliveryFailed
            onResendRequest={() => setMessage('Resend requested.')}
          />
          <RecipientProgress
            name="Sam Lee"
            email="sam@example.com"
            role="viewer"
            progress="Viewed"
            delivery="Provider accepted"
          />
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-26 Dashboard summary
          </Typography>
          <DashboardSummary
            counts={{ actionRequired: 2, drafts: 4, active: 7, completed: 12 }}
            onSelect={(key) => setMessage('Filter requested: ' + key)}
          />
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-27 Activity timeline
          </Typography>
          <ActivityTimeline
            entries={[
              {
                id: '3',
                summary: 'Alex signed',
                actorLabel: 'Alex Morgan · Signer',
                occurredAt: '2026-12-08T05:12:00Z',
                timeLabel: 'Today, 10:42',
              },
              {
                id: '2',
                summary: 'Sam viewed the document',
                actorLabel: 'Sam Lee · Viewer',
                occurredAt: '2026-12-08T03:45:00Z',
                timeLabel: 'Today, 09:15',
              },
              {
                id: '1',
                summary: 'Request sent',
                actorLabel: 'Document owner',
                occurredAt: '2026-12-07T10:50:00Z',
                timeLabel: 'Yesterday, 16:20',
              },
            ]}
          />
          <ActivityTimeline entries={[]} />
        </section>
        <p role="status">{message}</p>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Documents/Patterns',
  component: DocumentPatterns,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof DocumentPatterns>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
