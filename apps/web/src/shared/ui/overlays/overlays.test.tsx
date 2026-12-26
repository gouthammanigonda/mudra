import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { ContextPopover, HelpTooltip, OverflowMenu } from '../index';

test('overflow and context disclosure start closed with native button semantics', () => {
  const html = renderToStaticMarkup(
    <OverflowMenu actions={[{ id: 'rename', label: 'Rename', onSelect: () => undefined }]} />,
  );
  expect(html).toContain('aria-expanded="false"');
  expect(html).toContain('aria-haspopup="menu"');
  expect(html).toContain('ant-btn');
  expect(html).not.toContain('>Rename<');
  const popover = renderToStaticMarkup(
    <ContextPopover label="Details">Additional information</ContextPopover>,
  );
  expect(popover).not.toContain('Additional information');
});

test('supplemental tooltip description is associated even before visual display', () => {
  const html = renderToStaticMarkup(
    <HelpTooltip label="Help" text="Final PDF available after completion." />,
  );
  expect(html).toContain('aria-describedby=');
  expect(html).toContain('mudra-visually-hidden');
  expect(html).toContain('Final PDF available after completion.');
});
