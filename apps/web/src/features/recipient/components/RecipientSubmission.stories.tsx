import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import { Button } from '../../../shared/ui';
import { RecipientAccess, type RecipientAccessState } from './RecipientAccess';
import { RecipientSubmission, type SubmittedDocumentState } from './RecipientSubmission';

type Scenario = 'waiting' | 'finalizing' | 'failed' | 'completed' | 'final-link-required';
type Props = { scenario: Scenario; registered: boolean };

function initial(scenario: Scenario): SubmittedDocumentState {
  if (scenario === 'completed' || scenario === 'final-link-required') {
    return {
      kind: 'completed',
      finalAccess: scenario === 'completed' ? 'authorized' : 'separate-link-required',
    };
  }
  return { kind: scenario === 'failed' ? 'unavailable' : scenario, canReview: true };
}

function Fixture({ scenario, registered }: Props) {
  const [access, setAccess] = useState<RecipientAccessState>({
    kind: 'ready',
    scopeKey: 'synthetic-submission',
    destination: 'submitted',
  });
  const [state, setState] = useState(() => initial(scenario));
  const [refresh, setRefresh] = useState<'idle' | 'checking' | 'failed'>('idle');
  const [action, setAction] = useState('');
  return (
    <ThemeScope mode={registered ? 'registered' : 'guest'}>
      <RecipientAccess
        state={access}
        renderAuthorized={() => (
          <RecipientSubmission
            state={state}
            refresh={refresh}
            onRefresh={() => {
              setRefresh('checking');
              setAction('Synthetic refresh requested');
            }}
            onReviewSubmitted={() => setAction('Review submitted fields requested')}
            onViewFinal={() => setAction('View final requested')}
            onDownloadFinal={() => setAction('Download final requested — no actual PDF')}
            onExit={() => {
              setAccess({ kind: 'unavailable' });
              setAction('Exited synthetic submission');
            }}
            exitLabel={registered ? 'Back to received documents' : 'Exit'}
          />
        )}
      />
      <aside aria-label="Synthetic submission controls" style={{ padding: 'var(--space-16)' }}>
        <p>Synthetic status preview only. No real submission, email, polling or final artifact.</p>
        <Button
          label="Simulate finalizing"
          onClick={() => {
            setState({ kind: 'finalizing', canReview: true });
            setRefresh('idle');
          }}
        />
        <Button
          label="Simulate completed without final access"
          onClick={() => {
            setState({ kind: 'completed', finalAccess: 'separate-link-required' });
            setRefresh('idle');
          }}
        />
        <Button
          label="Simulate authorized final artifact"
          onClick={() => {
            setState({ kind: 'completed', finalAccess: 'authorized' });
            setRefresh('idle');
          }}
        />
        <Button label="Simulate refresh failure" onClick={() => setRefresh('failed')} />
        <Button label="Simulate access loss" onClick={() => setAccess({ kind: 'unavailable' })} />
        <p role="status">{action}</p>
      </aside>
    </ThemeScope>
  );
}

function Preview(props: Props) {
  return <Fixture key={props.scenario + String(props.registered)} {...props} />;
}
const meta = {
  title: 'Screens/UI-020 Submission status',
  component: Preview,
  args: { scenario: 'waiting', registered: false },
  argTypes: {
    scenario: {
      control: 'select',
      options: ['waiting', 'finalizing', 'failed', 'completed', 'final-link-required'],
    },
  },
} satisfies Meta<typeof Preview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Waiting: Story = {};
export const Finalizing: Story = { args: { scenario: 'finalizing' } };
export const Failed: Story = { args: { scenario: 'failed' } };
export const Completed: Story = { args: { scenario: 'completed' } };
export const FinalLinkRequired: Story = { args: { scenario: 'final-link-required' } };
