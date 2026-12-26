import { expect, test } from 'vitest';
import { getNavigationExamples } from './NavigationCatalog';

test('navigation and lists have source-backed variants and copyable standalone usage', () => {
  const families = getNavigationExamples();
  expect(Object.keys(families)).toEqual(['CMP-13', 'CMP-14', 'CMP-15', 'CMP-18', 'CMP-19']);
  expect(Object.values(families).map((items) => items.length)).toEqual([2, 3, 3, 2, 2]);
  for (const items of Object.values(families)) {
    expect(new Set(items.map(({ id }) => id)).size).toBe(items.length);
    for (const item of items) {
      expect(item.code).toContain('export function Example()');
      expect(item.code).not.toContain("from '../");
    }
  }
  expect(families['CMP-13']![0]!.code).toContain('<TabExamples mode="tabs" />');
  expect(families['CMP-14']![2]!.code).toContain('<NavigationExamples variant="drawer" />');
  expect(families['CMP-19']![1]!.code).toContain('ResponsiveFilters');
});
