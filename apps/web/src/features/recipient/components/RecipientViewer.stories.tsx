import { useEffect, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { OpenedLocalPdf } from '../../../shared/pdf/localPdfEngine';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import { Button } from '../../../shared/ui';
import { RecipientAccess, type RecipientAccessState } from './RecipientAccess';
import { RecipientViewer, type RecipientViewerState } from './RecipientViewer';
import { agreementViewerFixture, viewerFixture } from './viewerFixture';

type Scenario = 'agreement' | 'original' | 'final' | 'final-no-download' | 'load-error';
function Fixture({ scenario }: { scenario: Scenario }) {
  const [access, setAccess] = useState<RecipientAccessState>({
    kind: 'ready',
    scopeKey: 'synthetic-viewer',
    destination: scenario === 'original' || scenario === 'agreement' ? 'viewer' : 'final',
  });
  const [action, setAction] = useState('');
  const [displayCount, setDisplayCount] = useState(0);
  return (
    <ThemeScope mode="guest">
      <RecipientAccess
        state={access}
        renderAuthorized={() => (
          <Resource
            scenario={scenario}
            onAction={setAction}
            onFirstDisplay={() => setDisplayCount((count) => count + 1)}
            onExit={() => setAccess({ kind: 'unavailable' })}
          />
        )}
      />
      <aside aria-label="Synthetic viewer controls" style={{ padding: 'var(--space-16)' }}>
        <p>
          Synthetic PDF preview only. No private document access, viewed event or real final
          download.
        </p>
        <Button
          label="Simulate access loss"
          variant="secondary"
          onClick={() => setAccess({ kind: 'unavailable' })}
        />
        <p role="status">Successful local display events: {displayCount}</p>
        <p role="status">{action}</p>
      </aside>
    </ThemeScope>
  );
}
function Resource({
  scenario,
  onAction,
  onFirstDisplay,
  onExit,
}: {
  scenario: Scenario;
  onAction: (action: string) => void;
  onFirstDisplay: () => void;
  onExit: () => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<RecipientViewerState>({ kind: 'loading' });
  const final = scenario === 'final' || scenario === 'final-no-download';
  useEffect(() => {
    const controller = new AbortController();
    let resource: OpenedLocalPdf | undefined;
    setState({ kind: 'loading' });
    if (scenario === 'load-error' && attempt === 0) {
      setState({ kind: 'error' });
      return;
    }
    void import('../../../shared/pdf/localPdfEngine')
      .then(async ({ openLocalPdf }) => {
        const opened = await openLocalPdf(
          scenario === 'agreement' ? agreementViewerFixture() : viewerFixture(final),
          2,
          controller.signal,
        );
        if (controller.signal.aborted) {
          await opened.close();
          return;
        }
        resource = opened;
        setState({
          kind: 'ready',
          versionKey: 'fixture-' + String(final) + '-' + attempt,
          title:
            scenario === 'agreement'
              ? 'Service agreement'
              : 'Service agreement — synthetic fixture',
          document: opened.document,
          pages: opened.pages,
          content: final
            ? { kind: 'final', canDownload: scenario === 'final' }
            : { kind: 'original', documentStatus: 'Awaiting signatures' },
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ kind: 'error' });
      });
    return () => {
      controller.abort();
      if (resource) void resource.close().catch(() => undefined);
    };
  }, [scenario, attempt, final]);
  return (
    <RecipientViewer
      state={state}
      onRefresh={() => {
        setState({ kind: 'loading' });
        setAttempt((value) => value + 1);
      }}
      onDownloadFinal={() => onAction('Final download requested — synthetic only')}
      onFirstDisplay={onFirstDisplay}
      onExit={onExit}
    />
  );
}
function Preview({ scenario }: { scenario: Scenario }) {
  return <Fixture key={scenario} scenario={scenario} />;
}
const meta = {
  title: 'Screens/UI-021 Read-only viewer',
  component: Preview,
  args: { scenario: 'original' },
  argTypes: {
    scenario: {
      control: 'select',
      options: ['agreement', 'original', 'final', 'final-no-download', 'load-error'],
    },
  },
} satisfies Meta<typeof Preview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Original: Story = {};
export const Agreement: Story = { args: { scenario: 'agreement' } };
export const Final: Story = { args: { scenario: 'final' } };
export const FinalNoDownload: Story = { args: { scenario: 'final-no-download' } };
export const LoadError: Story = { args: { scenario: 'load-error' } };
