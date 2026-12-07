import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { DataList, Pagination } from '../index';

test('list renders a named native table and a responsive list with the same row data', () => {
  const html = renderToStaticMarkup(
    <DataList
      label="Documents"
      rows={[{ id: 'one', title: 'Agreement' }]}
      rowKey={(row) => row.id}
      columns={[{ key: 'title', label: 'Document', render: (row) => row.title }]}
      emptyMessage="No matching documents"
    />,
  );
  expect(html).toContain('<table aria-label="Documents">');
  expect(html).toContain('scope="col"');
  expect(html).toContain('mudra-mobile-list');
  expect(html.match(/Agreement/g)).toHaveLength(2);
});

test('empty list and page boundaries do not invent records', () => {
  const html = renderToStaticMarkup(
    <Pagination page={1} pageSize={10} total={0} onPageChange={() => undefined} />,
  );
  expect(html).toContain('0–0 of 0');
  expect(html.match(/disabled=""/g)).toHaveLength(2);
  expect(() =>
    renderToStaticMarkup(
      <Pagination page={3} pageSize={10} total={5} onPageChange={() => undefined} />,
    ),
  ).toThrow();
});
