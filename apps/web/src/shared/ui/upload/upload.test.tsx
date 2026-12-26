import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Dropzone, UploadRow } from '../index';

test('file selection has a native input, explicit action and caller-defined constraints', () => {
  const html = renderToStaticMarkup(
    <Dropzone
      title="Drop PDFs here"
      description="Up to 10 files"
      chooseLabel="Choose PDFs"
      accept="application/pdf"
      multiple
      disabled
      onFiles={() => undefined}
    />,
  );
  expect(html).toContain('type="file"');
  expect(html).toContain('accept="application/pdf"');
  expect(html).toContain('multiple=""');
  expect(html).toContain('disabled=""');
  expect(html).toContain('aria-describedby=');
});

test('upload progress is explicit and not confused with ready', () => {
  const html = renderToStaticMarkup(
    <UploadRow
      item={{
        id: '1',
        name: 'Contract.pdf',
        format: 'PDF',
        state: { kind: 'uploading', progress: 100 },
      }}
      onCancel={() => undefined}
      onPreview={() => undefined}
    />,
  );
  expect(html).toContain('ant-progress');
  expect(html).toContain('aria-valuemax="100"');
  expect(html).toContain('aria-valuenow="100"');
  expect(html).toContain('Uploading');
  expect(html).toContain('Cancel');
  expect(html).not.toContain('Preview');
  expect(html).not.toContain('Ready');
});

test('invalid progress cannot be rendered as valid', () => {
  expect(() =>
    renderToStaticMarkup(
      <UploadRow
        item={{
          id: '1',
          name: 'Contract.pdf',
          format: 'PDF',
          state: { kind: 'uploading', progress: 101 },
        }}
      />,
    ),
  ).toThrow('Upload progress must be between 0 and 100');
});

test('unknown upload totals remain indeterminate', () => {
  const html = renderToStaticMarkup(
    <UploadRow
      item={{
        id: '1',
        name: 'Contract.pdf',
        format: 'PDF',
        state: { kind: 'uploading' },
      }}
    />,
  );
  expect(html).toContain('<progress');
  expect(html).not.toContain('aria-valuenow=');
  expect(html).not.toContain('value="0"');
});
