import {
  Button,
  Checkbox,
  ContentState,
  DateControl,
  LoadingState,
  Pagination,
  ResponsiveFilters,
  SegmentedControl,
  Select,
  Typography,
} from '../../../shared/ui';
import { DocumentRows, type DocumentRow } from './DocumentRows';
import './documents.scss';

export type DocumentFilters = {
  scope: 'All' | 'Owned' | 'Received';
  search: string;
  status: string;
  date: string;
  from: string;
  to: string;
  sort: string;
  archived: boolean;
  page: number;
  pageSize: number;
};

export function initialDocumentFilters(): DocumentFilters {
  return {
    scope: 'All',
    search: '',
    status: 'All',
    date: 'Any time',
    from: '',
    to: '',
    sort: 'Recently updated',
    archived: false,
    page: 1,
    pageSize: 10,
  };
}

export type DocumentsState =
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'ready'; rows: readonly DocumentRow[]; total: number };

const options = (labels: readonly string[]) => labels.map((label) => ({ value: label, label }));
const scopes = ['All', 'Owned', 'Received'] as const;
const statuses = [
  'All',
  'Draft',
  'Action required',
  'Awaiting signatures',
  'Partially signed',
  'Completed',
  'Cancelled',
  'Expired',
  'Finalizing',
  'Finalization failed',
];

/** UI-007 presentation only; filters and authorized paginated projections are caller-owned. */
export function DocumentsContent({
  state,
  filters,
  onFiltersChange,
  onNewDocument,
  onDocumentAction,
  onRetry,
}: {
  state: DocumentsState;
  filters: DocumentFilters;
  onFiltersChange: (filters: DocumentFilters) => void;
  onNewDocument: () => void;
  onDocumentAction: (row: DocumentRow) => void;
  onRetry: () => void;
}) {
  const change = (patch: Partial<DocumentFilters>) =>
    onFiltersChange({ ...filters, page: 1, ...patch });
  const invalidDate = Boolean(filters.from && filters.to && filters.from > filters.to);
  const custom = filters.date === 'Custom range';
  const invalidRange = custom && invalidDate;

  return (
    <div className="mudra-dashboard-content">
      <header className="mudra-dashboard-heading">
        <div>
          <Typography as="h1" role="page-title">
            Documents
          </Typography>
          <Typography as="p" role="supporting">
            Everything you’ve sent and received.
          </Typography>
        </div>
        <Button label="New document" icon="plus" onClick={onNewDocument} />
      </header>
      <section className="mudra-dashboard-recent mudra-documents-panel" aria-label="Documents">
        <SegmentedControl
          label="Document scope"
          items={options(scopes)}
          value={filters.scope}
          onValueChange={(value) => {
            if (value === 'All' || value === 'Owned' || value === 'Received') {
              change({ scope: value, archived: value === 'Received' ? false : filters.archived });
            }
          }}
        />
        <ResponsiveFilters
          label="Document filters"
          searchLabel="Search document title"
          query={filters.search}
          onQueryChange={(search) => change({ search })}
          onReset={() => onFiltersChange(initialDocumentFilters())}
        >
          <Select
            label="Status"
            value={filters.status}
            options={options(statuses)}
            onValueChange={(status) => change({ status })}
          />
          <Select
            label="Date"
            value={filters.date}
            options={options(['Any time', 'Last 7 days', 'Last 30 days', 'Custom range'])}
            onValueChange={(date) => change({ date, from: '', to: '' })}
          />
          <Select
            label="Sort"
            value={filters.sort}
            options={options(['Recently updated', 'Title A–Z', 'Oldest first'])}
            onValueChange={(sort) => change({ sort })}
          />
          <Checkbox
            label="Archived"
            checked={filters.archived}
            disabled={filters.scope === 'Received'}
            onCheckedChange={(archived) => change({ archived })}
          />
          {custom && (
            <>
              <DateControl
                label="Created from"
                value={filters.from}
                onValueChange={(from) => change({ from })}
              />
              <DateControl
                label="Created to"
                value={filters.to}
                onValueChange={(to) => change({ to })}
                {...(invalidDate ? { error: 'End date must not precede start date.' } : {})}
              />
            </>
          )}
        </ResponsiveFilters>
        {invalidRange ? (
          <p role="status">Choose a valid date range.</p>
        ) : state.kind === 'loading' ? (
          <LoadingState label="Loading documents…" />
        ) : state.kind === 'unavailable' ? (
          <ContentState
            kind="error"
            title="Documents unavailable"
            message="We could not load your documents. Try again."
            action={{ label: 'Retry', onSelect: onRetry }}
          />
        ) : (
          <>
            <DocumentRows
              label="Document results"
              rows={state.rows}
              emptyMessage="No matching documents. Try changing your filters."
              onDocumentAction={onDocumentAction}
            />
            <div className="mudra-documents-pagination">
              <Select
                label="Rows per page"
                options={options(['10', '25', '50'])}
                value={String(filters.pageSize)}
                onValueChange={(size) => change({ pageSize: Number(size) })}
              />
              <Pagination
                page={filters.page}
                pageSize={filters.pageSize}
                total={state.total}
                onPageChange={(page) => onFiltersChange({ ...filters, page })}
              />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
