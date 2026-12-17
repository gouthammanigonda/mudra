import { expect, test } from 'vitest';
import { getSourceSpecimens } from '../shared/ui/theme-patterns/SourceSpecimens';
import { getDocumentSpecimens } from '../features/documents';
import { getThemeExamples, getThemeSpecimens } from '../shared/ui/theme-patterns/ThemeCatalog';

test('all 36 catalog families have interactive source specimens', () => {
  const props = { preset: 'Light', density: 'Default' } as const;
  const entries = {
    ...getSourceSpecimens(),
    ...getDocumentSpecimens(),
    ...getThemeSpecimens(props),
  };
  expect(Object.keys(entries).sort()).toEqual(
    Array.from({ length: 36 }, (_, index) => 'CMP-' + String(index + 1).padStart(2, '0')),
  );
  const themes = getThemeExamples(props);
  expect(Object.values(themes).map((items) => items.length)).toEqual([3, 3, 1]);
  expect(themes['CMP-35']![1]!.code).toContain(
    '<StudioSpecimen preset="Light" density="Default" variant="invalid" />',
  );
  expect(themes['CMP-36']![0]!.code).toContain(
    "from './shared/ui/theme-patterns/ComponentCatalog'",
  );
});
