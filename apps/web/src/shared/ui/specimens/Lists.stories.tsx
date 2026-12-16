import { DatePicker, Pagination, Select } from 'antd';
import dayjs from 'dayjs';
import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { getPageRange } from '../display/paginationValues';
import { Field } from '../fields/Field';
import { labelSelectPopup } from '../fields/labelSelectPopup';
import { isDateOnly } from '../fields/dateOnly';
import { ThemeScope } from '../../theme/ThemeScope';
import {
  Button,
  DataList,
  FilterToolbar,
  StatusIndicator,
  Typography,
  type SortDirection,
} from '../index';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

const documents = [
  { id: '1', title: 'Service agreement', status: 'Draft', updated: '2026-12-01' },
  { id: '2', title: 'Offer letter', status: 'Completed', updated: '2026-12-03' },
  { id: '3', title: 'Rental agreement', status: 'Draft', updated: '2026-12-02' },
];

export function ListSpecimens({ preset, density }: CoreSpecimenProps) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [direction, setDirection] = useState<SortDirection>('descending');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState('None');
  const pageSize = 2;
  const filtered = documents
    .filter(
      (row) =>
        row.title.toLowerCase().includes(query.toLowerCase()) &&
        (status === 'all' || row.status === status) &&
        (from === '' || row.updated >= from),
    )
    .sort((a, b) =>
      direction === 'ascending'
        ? a.updated.localeCompare(b.updated)
        : b.updated.localeCompare(a.updated),
    );

  const range = getPageRange(page, pageSize, filtered.length);

  function reset() {
    setQuery('');
    setStatus('all');
    setFrom('');
    setDirection('descending');
    setPage(1);
  }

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
          Documents
        </Typography>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-19 Search and filters
          </Typography>
          <FilterToolbar
            label="Document filters"
            searchLabel="Search documents"
            query={query}
            onQueryChange={(next) => {
              setQuery(next);
              setPage(1);
            }}
            onReset={reset}
          >
            <Field label="Status">
              {(attributes) => (
                <Select<string>
                  id={attributes.id}
                  aria-label="Status"
                  popupRender={labelSelectPopup('Status')}
                  aria-required={attributes.required}
                  aria-invalid={attributes['aria-invalid']}
                  aria-describedby={attributes['aria-describedby']}
                  disabled={attributes.disabled}
                  className="mudra-field-control mudra-antd-field"
                  virtual={false}
                  value={status}
                  options={[
                    { value: 'all', label: 'All statuses' },
                    { value: 'Draft', label: 'Draft' },
                    { value: 'Completed', label: 'Completed' },
                  ]}
                  onChange={(next) => {
                    setStatus(next);
                    setPage(1);
                  }}
                />
              )}
            </Field>
            <Field label="Sort">
              {(attributes) => (
                <Select<string>
                  id={attributes.id}
                  aria-label="Sort"
                  popupRender={labelSelectPopup('Sort')}
                  aria-required={attributes.required}
                  aria-invalid={attributes['aria-invalid']}
                  aria-describedby={attributes['aria-describedby']}
                  disabled={attributes.disabled}
                  className="mudra-field-control mudra-antd-field"
                  virtual={false}
                  value={direction}
                  options={[
                    { value: 'descending', label: 'Newest first' },
                    { value: 'ascending', label: 'Oldest first' },
                  ]}
                  onChange={(next) => {
                    setDirection(next === 'ascending' ? 'ascending' : 'descending');
                    setPage(1);
                  }}
                />
              )}
            </Field>
            <Field label="Updated from">
              {(attributes) => (
                <DatePicker
                  id={attributes.id}
                  aria-label="Updated from"
                  className="mudra-field-control mudra-antd-field"
                  format="DD/MM/YYYY"
                  value={from ? dayjs(from) : null}
                  onChange={(next) => {
                    const value = next?.format('YYYY-MM-DD') ?? '';
                    if (value === '' || isDateOnly(value)) {
                      setFrom(value);
                      setPage(1);
                    }
                  }}
                />
              )}
            </Field>
          </FilterToolbar>
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-18 Table and list
          </Typography>
          <DataList
            label="Document results"
            rows={filtered.slice((page - 1) * pageSize, page * pageSize)}
            rowKey={(row) => row.id}
            sort={{ key: 'updated', direction }}
            onSortChange={(next) => {
              setDirection(next.direction);
              setPage(1);
            }}
            emptyMessage="No matching documents. Try changing your filters."
            columns={[
              { key: 'title', label: 'Document', render: (row) => row.title },
              {
                key: 'status',
                label: 'Status',
                render: (row) => (
                  <StatusIndicator
                    label={row.status}
                    tone={row.status === 'Completed' ? 'success' : 'neutral'}
                  />
                ),
              },
              { key: 'updated', label: 'Updated', sortable: true, render: (row) => row.updated },
              {
                key: 'action',
                label: 'Action',
                render: (row) => (
                  <Button
                    label={'View ' + row.title}
                    variant="secondary"
                    onClick={() => setSelected(row.title)}
                  />
                ),
              },
            ]}
          />
          <nav aria-label="Pagination">
            <Pagination
              current={page}
              pageSize={pageSize}
              total={filtered.length}
              showSizeChanger={false}
              simple={{ readOnly: true }}
              locale={{ prev_page: 'Previous page', next_page: 'Next page' }}
              showTotal={(total) => range.start + '–' + range.end + ' of ' + total}
              onChange={setPage}
            />
          </nav>
          <p role="status">Selected: {selected}</p>
        </section>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Display/Lists and filters',
  component: ListSpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof ListSpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
