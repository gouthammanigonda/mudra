import {
  Button,
  ContentState,
  DataList,
  Icon,
  LoadingState,
  StatusIndicator,
  Typography,
  type Column,
  type StatusTone,
} from '../../../shared/ui';
import { DashboardSummary, type DashboardCounts } from './DocumentPatterns';
import './dashboard.scss';

export type RecentDocument = {
  id: string;
  title: string;
  scope: 'Owned' | 'Received';
  status: string;
  tone: StatusTone;
  updatedAt: string;
  updatedLabel: string;
  action?: 'Resume' | 'Sign' | 'View';
};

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
  const columns: readonly Column<RecentDocument>[] = [
    {
      key: 'document',
      label: 'Document',
      render: (row) => (
        <div className="mudra-dashboard-document">
          <span className="mudra-dashboard-file-icon">
            <Icon name="file" size={24} />
          </span>
          <div>
            <strong>{row.title}</strong>
            <Typography as="div" role="metadata">
              {row.scope} · PDF
            </Typography>
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusIndicator label={row.status} tone={row.tone} />,
    },
    {
      key: 'updated',
      label: 'Updated',
      render: (row) => <time dateTime={row.updatedAt}>{row.updatedLabel}</time>,
    },
    {
      key: 'action',
      label: 'Action',
      render: (row) =>
        row.action ? (
          <Button label={row.action} variant="secondary" onClick={() => onDocumentAction(row)} />
        ) : (
          <span>Unavailable</span>
        ),
    },
  ];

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
              <Button label="View all" variant="tertiary" icon="arrow" onClick={onViewAll} />
            </div>
            <DataList
              label="Recent documents"
              rows={state.recent.slice(0, 5)}
              rowKey={(row) => row.id}
              columns={columns}
              emptyMessage="No documents yet."
            />
          </section>
        </>
      )}
    </div>
  );
}
