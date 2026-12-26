import { expect, test } from 'vitest';
import { getFeedbackExamples } from './FeedbackCatalog';

test('feedback and overlays expose the actual source for every supported family variant', () => {
  const examples = getFeedbackExamples();
  expect(Object.keys(examples)).toEqual(['CMP-20', 'CMP-21', 'CMP-22', 'CMP-23']);
  expect(Object.values(examples).map((items) => items.length)).toEqual([4, 5, 3, 5]);
  for (const family of Object.values(examples)) {
    expect(new Set(family.map(({ id }) => id)).size).toBe(family.length);
    for (const item of family) {
      expect(item.code).toContain('export function Example()');
      expect(item.code).not.toContain("from '../");
    }
  }
  expect(examples['CMP-21']!.find(({ id }) => id === 'pending')!.code).toContain(
    '<OverlayExamples variant="pending" />',
  );
  expect(examples['CMP-23']!.find(({ id }) => id === 'error')!.code).toContain(
    '<FeedbackExamples variant="error" />',
  );
});
