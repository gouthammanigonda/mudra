import { Button, ContentState, LoadingState, Typography } from '../../../shared/ui';
import { DashboardSummary, type DashboardCounts } from './DocumentPatterns';
import { DocumentRows, type DocumentRow } from './DocumentRows';
import './dashboard.scss';

export type RecentDocument = DocumentRow;

export type DashboardState =
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'ready'; counts: DashboardCounts; recent: readonly RecentDocument[] };

type Props = {
  state: DashboardState;
  onNewDocument: () => void;
  onViewAll: () => void;
  onSelectSummary: (key: keyof DashboardCounts) => void;
  onDocumentAction: (document: RecentDocument) => void;
  onRetry: () => void;
};

/** UI-006 presentation: the verified route supplies authorized server projections and actions. */
export function DashboardContent({
  state,
  onNewDocument,
  onViewAll,
  onSelectSummary,
  onDocumentAction,
  onRetry,
}: Props) {
  return (
    <div className="mudra-dashboard-content">
      <header className="mudra-dashboard-heading">
        <div>
          <Typography as="h1" role="page-title">
            Dashboard
          </Typography>
          <Typography as="p" role="supporting">
            Your documents. Your next move.
          </Typography>
        </div>
        <Button label="New document" icon="plus" onClick={onNewDocument} />
      </header>
      {state.kind === 'loading' ? (
        <LoadingState label="Loading dashboard…" />
      ) : state.kind === 'unavailable' ? (
        <ContentState
          kind="error"
          title="Dashboard unavailable"
          message="We could not load your documents. Try again."
          action={{ label: 'Retry', onSelect: onRetry }}
        />
      ) : (
        <>
          <DashboardSummary counts={state.counts} onSelect={onSelectSummary} />
          <section className="mudra-dashboard-recent" aria-labelledby="dashboard-recent-heading">
            <div className="mudra-dashboard-heading">
              <Typography as="h2" role="section-title" id="dashboard-recent-heading">
                Recent documents
              </Typography>
              <Button
                label="View all"
                variant="tertiary"
                icon="arrow"
                iconPosition="end"
                onClick={onViewAll}
              />
            </div>
            <DocumentRows
              label="Recent documents"
              rows={state.recent.slice(0, 5)}
              emptyMessage="No documents yet."
              onDocumentAction={onDocumentAction}
            />
          </section>
        </>
      )}
    </div>
  );
}
