import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import { Button, Notice, Typography } from '../../../shared/ui';
import type { CoreSpecimenProps } from '../../../shared/ui/specimens/CoreSpecimens';
import {
  RecipientAccess,
  type RecipientAccessState,
  type RecipientDestination,
} from './RecipientAccess';

type Scenario =
  | 'resolving'
  | 'unavailable'
  | 'sign-in'
  | 'received'
  | 'retryable'
  | RecipientDestination;
type Props = CoreSpecimenProps & { scenario: Scenario; registered: boolean };

function initialState(scenario: Scenario): RecipientAccessState {
  switch (scenario) {
    case 'resolving':
    case 'retryable':
    case 'unavailable':
      return { kind: scenario };
    case 'sign-in':
    case 'received':
      return { kind: 'unavailable', permittedReturn: scenario };
    default:
      return { kind: 'ready', scopeKey: 'synthetic-scope', destination: scenario };
  }
}

const labels: Record<RecipientDestination, string> = {
  signing: 'Signing workspace',
  viewer: 'Read-only viewer',
  submitted: 'Submitted fields',
  final: 'Final document',
};

function Fixture({ scenario }: { scenario: Scenario }) {
  const [state, setState] = useState<RecipientAccessState>(() => initialState(scenario));
  const [action, setAction] = useState('');
  return (
    <>
      <RecipientAccess
        state={state}
        renderAuthorized={(destination) => (
          <main className="mudra-recipient-main">
            <section className="mudra-recipient-card" aria-label={labels[destination]}>
              <Typography as="h1" role="page-title">
                {labels[destination]}
              </Typography>
              <Typography as="p" role="body">
                Service agreement · synthetic fixture
              </Typography>
              <Notice
                tone="info"
                title="Resolved preview destination"
                message="This is a presentation specimen, not a real authorized document or server response."
              />
            </section>
          </main>
        )}
        onRetry={() => {
          setAction('Retry requested');
          setState({ kind: 'resolving' });
        }}
        onSignIn={() => setAction('Safe sign-in requested')}
        onReceived={() => setAction('Received documents requested')}
      />
      <aside aria-label="Synthetic access controls" style={{ padding: 'var(--space-16)' }}>
        <p>
          Synthetic preview only — no real invitation, access token, document request or submission.
        </p>
        <Button
          label="Simulate access loss"
          variant="secondary"
          onClick={() => setState({ kind: 'unavailable' })}
        />
        <p role="status">{action}</p>
      </aside>
    </>
  );
}

function Preview({ preset, density, scenario, registered }: Props) {
  return (
    <ThemeScope
      mode={registered ? 'registered' : 'guest'}
      selection={{
        kind: 'custom',
        preset,
        editable: { ...getPresetEditableTheme(preset), density },
      }}
    >
      <Fixture key={scenario + String(registered)} scenario={scenario} />
    </ThemeScope>
  );
}

const meta = {
  title: 'Screens/UI-016 Recipient access',
  component: Preview,
  args: { preset: 'Light', density: 'Default', scenario: 'resolving', registered: false },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
    scenario: {
      control: 'select',
      options: [
        'resolving',
        'unavailable',
        'sign-in',
        'received',
        'retryable',
        'signing',
        'viewer',
        'submitted',
        'final',
      ],
    },
  },
} satisfies Meta<typeof Preview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Resolving: Story = {};
export const Unavailable: Story = { args: { scenario: 'unavailable' } };
export const Retryable: Story = { args: { scenario: 'retryable' } };
export const WrongAccount: Story = { args: { scenario: 'sign-in', registered: true } };
export const ReceivedReturn: Story = { args: { scenario: 'received', registered: true } };
export const Signing: Story = { args: { scenario: 'signing' } };
export const Viewer: Story = { args: { scenario: 'viewer' } };
export const Submitted: Story = { args: { scenario: 'submitted' } };
export const Final: Story = { args: { scenario: 'final' } };
