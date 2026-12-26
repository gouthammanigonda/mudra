import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import { Button, Notice, StatusIndicator, Typography } from '../../../shared/ui';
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
type Props = CoreSpecimenProps & { scenario: Scenario; registered: boolean; invitation?: boolean };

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

/** Canonical HTML invitation specimen only. DOC-011 requires direct authorized entry in the app. */
function InvitationFixture() {
  const [destination, setDestination] = useState<Scenario | null>(null);
  if (destination) return <Fixture scenario={destination} />;
  return (
    <div className="mudra-recipient-access">
      <header className="mudra-recipient-head">
        <div className="mudra-recipient-brand">
          <span className="mudra-recipient-wordmark">
            mudra<span>.</span>
          </span>
          <span>Secure recipient access</span>
        </div>
        <StatusIndicator label="Invitation preview" />
      </header>
      <main className="mudra-recipient-main">
        <section
          className="mudra-recipient-card mudra-recipient-invitation"
          aria-label="Invitation preview"
        >
          <div
            className="mudra-recipient-stamp mudra-recipient-stamp--submitted"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="5" y="10" width="14" height="11" rx="2" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3 M12 14v3" />
            </svg>
          </div>
          <Typography as="p" role="eyebrow">
            DOCUMENT INVITATION
          </Typography>
          <Typography as="h1" role="page-title">
            You’ve been invited.
          </Typography>
          <Typography as="p" role="supporting">
            Jamie Chen has requested your signature on <strong>Service agreement</strong>.
          </Typography>
          <div className="mudra-recipient-invitation-summary">
            <strong>Alex Morgan</strong>
            <Typography as="p" role="metadata">
              Signer · alex@example.invalid
            </Typography>
            <Typography as="p" role="metadata">
              Access link expires after 7 days (policy example).
            </Typography>
          </div>
          <div className="mudra-recipient-invitation-actions">
            <Button label="Review and sign" onClick={() => setDestination('signing')} />
            <Button
              label="Read-only viewer preview"
              variant="secondary"
              onClick={() => setDestination('viewer')}
            />
            <Button
              label="Invalid link example"
              variant="tertiary"
              onClick={() => setDestination('unavailable')}
            />
          </div>
          <Typography as="p" role="metadata">
            Synthetic invitation · No actual access token
          </Typography>
        </section>
      </main>
    </div>
  );
}

function Preview({ preset, density, scenario, registered, invitation = false }: Props) {
  return (
    <ThemeScope
      mode={registered ? 'registered' : 'guest'}
      selection={{
        kind: 'custom',
        preset,
        editable: { ...getPresetEditableTheme(preset), density },
      }}
    >
      {invitation ? (
        <InvitationFixture />
      ) : (
        <Fixture key={scenario + String(registered)} scenario={scenario} />
      )}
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

export const Invitation: Story = { args: { invitation: true } };
