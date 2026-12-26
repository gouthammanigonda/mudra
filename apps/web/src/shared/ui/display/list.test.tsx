import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { DataList } from '../index';
import { getPageRange } from './paginationValues';

test('AntD table and responsive cards use the same named row data', () => {
  const html = renderToStaticMarkup(
    <DataList
      label="Documents"
      rows={[{ id: 'one', title: 'Agreement' }]}
      rowKey={(row) => row.id}
      columns={[{ key: 'title', label: 'Document', render: (row) => row.title }]}
      emptyMessage="No matching documents"
    />,
  );
  expect(html).toContain('ant-table');
  expect(html).toMatch(/<table[^>]*aria-label="Documents"/);
  expect(html).toContain('mudra-mobile-list');
  expect(html).toContain('ant-card');
  expect(html.match(/Agreement/g)).toHaveLength(2);
});

test('empty list and page boundaries do not invent records', () => {
  expect(getPageRange(1, 10, 0)).toEqual({ start: 0, end: 0, pages: 1 });
  expect(getPageRange(2, 2, 3)).toEqual({ start: 3, end: 3, pages: 2 });
  expect(() => getPageRange(3, 10, 5)).toThrow();
});
