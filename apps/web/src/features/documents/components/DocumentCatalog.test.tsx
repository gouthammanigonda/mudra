import { expect, test } from 'vitest';
import { getDocumentExamples } from './DocumentCatalog';
import { getUploadExamples } from '../../../shared/ui/specimens/UploadCatalog';

test('document showcase uses actual source modules with correct root imports', () => {
  const upload = getUploadExamples();
  expect(upload.map(({ id }) => id)).toEqual(['selection', 'states', 'additional']);
  const examples = getDocumentExamples();
  expect(Object.keys(examples)).toEqual(['CMP-25', 'CMP-26', 'CMP-27']);
  expect(Object.values(examples).map((entries) => entries.length)).toEqual([3, 2, 2]);
  expect(examples['CMP-25']![0]!.code).toContain(
    "from './features/documents/components/DocumentPatterns'",
  );
  expect(examples['CMP-25']![0]!.code).toContain('<DocumentExamples variant="recipients" />');
});
