import type { ReactNode } from 'react';
import { Button } from '../Button';

export type SortDirection = 'ascending' | 'descending';
export type Column<Row> = {
  key: string;
  label: string;
  render: (row: Row) => ReactNode;
  sortable?: boolean;
};
type Sort = { key: string; direction: SortDirection };

type Props<Row> = {
  label: string;
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  columns: readonly Column<Row>[];
  sort?: Sort;
  onSortChange?: (sort: Sort) => void;
  emptyMessage: string;
};

/** Caller owns ordering, fetching and actions. Mobile view uses the same column definitions. */
export function DataList<Row>({
  label,
  rows,
  rowKey,
  columns,
  sort,
  onSortChange,
  emptyMessage,
}: Props<Row>) {
  if (
    !label.trim() ||
    columns.length === 0 ||
    new Set(columns.map((column) => column.key)).size !== columns.length ||
    new Set(rows.map(rowKey)).size !== rows.length
  ) {
    throw new Error('Data list requires a name, unique columns and unique rows');
  }
  if (rows.length === 0) return <p className="mudra-list-empty">{emptyMessage}</p>;
  return (
    <div className="mudra-data-list">
      <div className="mudra-desktop-list">
        <table aria-label={label}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={sort?.key === column.key ? sort.direction : undefined}
                >
                  {column.sortable && onSortChange ? (
                    <button
                      type="button"
                      onClick={() =>
                        onSortChange({
                          key: column.key,
                          direction:
                            sort?.key === column.key && sort.direction === 'ascending'
                              ? 'descending'
                              : 'ascending',
                        })
                      }
                    >
                      {column.label}
                      {sort?.key === column.key && (
                        <span aria-hidden="true">
                          {sort.direction === 'ascending' ? ' ↑' : ' ↓'}
                        </span>
                      )}
                    </button>
                  ) : (
                    column.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((column) => (
                  <td key={column.key}>{column.render(row)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="mudra-mobile-list" aria-label={label}>
        {rows.map((row) => (
          <li key={rowKey(row)}>
            <dl>
              {columns.map((column) => (
                <div key={column.key}>
                  <dt>{column.label}</dt>
                  <dd>{column.render(row)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}

type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  pending?: boolean;
};

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  pending = false,
}: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (
    ![page, pageSize, total].every(Number.isSafeInteger) ||
    pageSize < 1 ||
    total < 0 ||
    page < 1 ||
    page > pages
  ) {
    throw new Error('Invalid pagination bounds');
  }
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  return (
    <nav className="mudra-pagination" aria-label="Pagination">
      <span>
        {start}–{end} of {total}
      </span>
      <div className="mudra-pagination-actions">
        <Button
          label="Previous page"
          variant="secondary"
          disabled={pending || page === 1}
          onClick={() => onPageChange(page - 1)}
        />
        <span>
          Page {page} of {pages}
        </span>
        <Button
          label="Next page"
          variant="secondary"
          disabled={pending || page === pages}
          onClick={() => onPageChange(page + 1)}
        />
      </div>
    </nav>
  );
}
