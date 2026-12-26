import { expect, test } from 'vitest';
import { getSourceSpecimens } from '../shared/ui/theme-patterns/SourceSpecimens';
import { getCatalogEntries } from '../shared/ui/theme-patterns/catalogEntries';
import { getThemeExamples } from '../shared/ui/theme-patterns/ThemeCatalog';
import { CatalogExample } from '../shared/ui/theme-patterns/CatalogExample';
import { dialogExampleVariants } from '../shared/ui/overlays/DialogExample';
import dialogSource from '../shared/ui/overlays/DialogExample.tsx?raw';
import { normalizeSpecimenSource } from '../shared/ui/theme-patterns/sourceModuleExample';
import { renderToStaticMarkup } from 'react-dom/server';

test('catalog strictly exposes the five owner-approved component families', () => {
  const expectedIds = ['CMP-01', 'CMP-02', 'CMP-03', 'CMP-16', 'CMP-21'];
  const specimens = getSourceSpecimens();
  const entries = getCatalogEntries('Light', 'Default');
  expect(Object.keys(specimens).sort()).toEqual(expectedIds);
  expect(entries.map((entry) => entry.id)).toEqual(expectedIds);
  expect(entries.map((entry) => entry.name)).toEqual([
    'Typography',
    'Icon',
    'Button',
    'Card',
    'Dialog (Modal)',
  ]);
});

test('Dialog catalog source snippet uses Dialog without Sheet and resolves imports cleanly', () => {
  const normalized = normalizeSpecimenSource(dialogSource, 'shared/ui/overlays/DialogExample.tsx');
  expect(dialogExampleVariants).toEqual(['default', 'wide', 'pending', 'no-footer']);
  expect(normalized).toContain("from './shared/ui/Button'");
  expect(normalized).toContain("from './shared/ui/overlays/ScopedOverlay'");
  expect(normalized).not.toContain('<Sheet');
  expect(normalized).not.toContain("from '../");
});

test('theme specimen helpers remain available outside the five-family catalog', () => {
  const themes = getThemeExamples({ preset: 'Light', density: 'Default' });
  expect(Object.values(themes).map((items) => items.length)).toEqual([3, 3, 1]);
  expect(themes['CMP-35']![1]!.code).toContain(
    '<StudioSpecimen preset="Light" density="Default" variant="invalid" />',
  );
  expect(themes['CMP-36']![0]!.code).toContain(
    "from './shared/ui/theme-patterns/ComponentCatalog'",
  );
  const nestedHtml = renderToStaticMarkup(<CatalogExample preset="Light" density="Default" />);
  expect(nestedHtml).toContain('CMP-01 Typography');
  expect(nestedHtml).toContain('CMP-03 Button');
  expect(nestedHtml).toContain('CMP-16 Card');
  expect(nestedHtml).not.toContain('CMP-22');
});
