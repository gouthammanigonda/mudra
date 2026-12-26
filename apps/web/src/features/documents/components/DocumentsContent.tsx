import { Checkbox, DatePicker, Pagination, Segmented, Select } from 'antd';
import dayjs from 'dayjs';
import { Field } from '../../../shared/ui/fields/Field';
import { labelDatePanel } from '../../../shared/ui/fields/labelDatePanel';
import { labelSelectPopup } from '../../../shared/ui/fields/labelSelectPopup';
import {
  Button,
  ContentState,
  LoadingState,
  ResponsiveFilters,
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
        <Segmented<string>
          aria-label="Document scope"
          options={options(scopes)}
          value={filters.scope}
          onChange={(value) => {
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
          <Field label="Status">
            {(attributes) => (
              <Select<string>
                id={attributes.id}
                aria-label="Status"
                popupRender={labelSelectPopup('Status')}
                className="mudra-field-control mudra-antd-field"
                virtual={false}
                value={filters.status}
                options={options(statuses)}
                onChange={(status) => change({ status })}
              />
            )}
          </Field>
          <Field label="Date">
            {(attributes) => (
              <Select<string>
                id={attributes.id}
                aria-label="Date"
                popupRender={labelSelectPopup('Date')}
                className="mudra-field-control mudra-antd-field"
                virtual={false}
                value={filters.date}
                options={options(['Any time', 'Last 7 days', 'Last 30 days', 'Custom range'])}
                onChange={(date) => change({ date, from: '', to: '' })}
              />
            )}
          </Field>
          <Field label="Sort">
            {(attributes) => (
              <Select<string>
                id={attributes.id}
                aria-label="Sort"
                popupRender={labelSelectPopup('Sort')}
                className="mudra-field-control mudra-antd-field"
                virtual={false}
                value={filters.sort}
                options={options(['Recently updated', 'Title A–Z', 'Oldest first'])}
                onChange={(sort) => change({ sort })}
              />
            )}
          </Field>
          <Checkbox
            checked={filters.archived}
            disabled={filters.scope === 'Received'}
            onChange={(event) => change({ archived: event.target.checked })}
          >
            Archived
          </Checkbox>
          {custom && (
            <>
              <Field label="Created from">
                {(attributes) => (
                  <DatePicker
                    id={attributes.id}
                    aria-label="Created from"
                    format="DD/MM/YYYY"
                    className="mudra-field-control mudra-antd-field"
                    panelRender={labelDatePanel}
                    value={filters.from ? dayjs(filters.from, 'YYYY-MM-DD') : null}
                    onChange={(date) => change({ from: date ? date.format('YYYY-MM-DD') : '' })}
                  />
                )}
              </Field>
              <Field
                label="Created to"
                {...(invalidDate ? { error: 'End date must not precede start date.' } : {})}
              >
                {(attributes) => (
                  <DatePicker
                    id={attributes.id}
                    aria-label="Created to"
                    aria-invalid={attributes['aria-invalid']}
                    aria-describedby={attributes['aria-describedby']}
                    format="DD/MM/YYYY"
                    className="mudra-field-control mudra-antd-field"
                    panelRender={labelDatePanel}
                    value={filters.to ? dayjs(filters.to, 'YYYY-MM-DD') : null}
                    onChange={(date) => change({ to: date ? date.format('YYYY-MM-DD') : '' })}
                  />
                )}
              </Field>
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
              <Field label="Rows per page">
                {(attributes) => (
                  <Select<string>
                    id={attributes.id}
                    aria-label="Rows per page"
                    popupRender={labelSelectPopup('Rows per page')}
                    className="mudra-field-control mudra-antd-field"
                    virtual={false}
                    options={options(['10', '25', '50'])}
                    value={String(filters.pageSize)}
                    onChange={(size) => change({ pageSize: Number(size) })}
                  />
                )}
              </Field>
              <Pagination
                current={filters.page}
                pageSize={filters.pageSize}
                total={state.total}
                showSizeChanger={false}
                onChange={(page) => onFiltersChange({ ...filters, page })}
              />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
