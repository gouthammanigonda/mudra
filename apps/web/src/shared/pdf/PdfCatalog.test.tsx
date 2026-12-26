import { expect, test } from 'vitest';
import { getPdfExamples } from './PdfCatalog';

test('PDF catalog covers all six families and copies actual source with normalized imports', () => {
  const examples = getPdfExamples();
  expect(Object.keys(examples)).toEqual([
    'CMP-28',
    'CMP-29',
    'CMP-30',
    'CMP-31',
    'CMP-32',
    'CMP-33',
  ]);
  expect(Object.values(examples).map((items) => items.length)).toEqual([2, 3, 4, 2, 4, 4]);
  expect(examples['CMP-28']![0]!.code).toContain("from './shared/pdf/PdfPatterns'");
  expect(examples['CMP-30']![2]!.code).toContain('<PdfExamples variant="radio-properties" />');
  expect(examples['CMP-32']![2]!.code).toContain('<SigningExamples variant="mark-upload" />');
});
