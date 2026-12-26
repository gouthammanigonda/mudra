import { Card, Empty, Table, type TableColumnsType } from 'antd';
import type { ReactNode } from 'react';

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

/** Responsive document-list composition; the caller owns sorting and fetching. */
export function DataList<Row extends object>({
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
  if (rows.length === 0) return <Empty description={emptyMessage} />;

  const tableColumns: TableColumnsType<Row> = columns.map((column) => ({
    key: column.key,
    title: column.label,
    render: (_value: unknown, row: Row) => column.render(row),
    ...(column.sortable && onSortChange
      ? {
          sorter: true,
          sortOrder:
            sort?.key === column.key
              ? sort.direction === 'ascending'
                ? 'ascend'
                : 'descend'
              : null,
        }
      : {}),
  }));

  return (
    <div className="mudra-data-list">
      <div className="mudra-desktop-list">
        <Table<Row>
          aria-label={label}
          rowKey={rowKey}
          columns={tableColumns}
          dataSource={rows}
          tableLayout="fixed"
          pagination={false}
          sortDirections={['ascend', 'descend', 'ascend']}
          showSorterTooltip={false}
          onChange={(_pagination, _filters, sorter, extra) => {
            if (extra.action !== 'sort' || Array.isArray(sorter) || !sorter.order) return;
            if (typeof sorter.columnKey !== 'string') return;
            onSortChange?.({
              key: sorter.columnKey,
              direction: sorter.order === 'ascend' ? 'ascending' : 'descending',
            });
          }}
        />
      </div>
      <ul className="mudra-mobile-list" aria-label={label}>
        {rows.map((row) => (
          <li key={rowKey(row)}>
            <Card>
              <dl>
                {columns.map((column) => (
                  <div key={column.key}>
                    <dt>{column.label}</dt>
                    <dd>{column.render(row)}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
