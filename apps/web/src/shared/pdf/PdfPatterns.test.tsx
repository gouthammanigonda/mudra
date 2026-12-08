import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { FieldOverlay, FieldPalette } from './PdfPatterns';

test('palette offers all eight types without implementing placement', () => {
  const html = renderToStaticMarkup(<FieldPalette selected="Text" onSelect={() => undefined} />);
  expect(html.match(/<button/g)).toHaveLength(8);
  expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
});

test('locked overlay retains identity and exposes no edit action or handles', () => {
  const html = renderToStaticMarkup(
    <FieldOverlay
      type="Signature"
      recipient={{ slot: 10, label: 'Example' }}
      selected
      locked
      onSelect={() => undefined}
    />,
  );
  expect(html).toContain('10 · Example / Signature / Optional / Locked');
  expect(html).not.toContain('<button');
  expect(html).not.toContain('mudra-overlay-handles');
});

test('unassigned invalid state is conveyed through text as well as styling', () => {
  const html = renderToStaticMarkup(<FieldOverlay type="Text" invalid required />);
  expect(html).toContain('Unassigned / Text / Required / Invalid');
  expect(html).toContain('data-slot="unassigned"');
});
