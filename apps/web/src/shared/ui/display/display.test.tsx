import { contrastRatio, presetNames, resolveTheme } from '@mudra/design-tokens';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Card, StatusIndicator, SummaryCard } from '../index';

test('card exposes a named section with a semantic heading', () => {
  const html = renderToStaticMarkup(
    <Card title="Document details" headingAs="h3">
      Synthetic content
    </Card>,
  );
  expect(html).toContain('<section');
  expect(html).toContain('ant-card');
  expect(html).toContain('aria-labelledby=');
  expect(html).toContain('<h3');
  expect(html).toContain('Document details');
});

test('summary card has one named native action and decorative art', () => {
  const html = renderToStaticMarkup(
    <SummaryCard label="Action required" value={2} emphasis onSelect={() => undefined} />,
  );
  expect(html.match(/<button/g)).toHaveLength(1);
  expect(html).toContain('ant-btn');
  expect(html).toContain('Action required');
  expect(html).toContain('>2</span>');
  expect(html).toContain('View documents');
  expect(html).not.toContain('aria-label=');
  expect(html).toContain('type="button"');
  expect(html).toContain('aria-hidden="true"');
  expect(() =>
    renderToStaticMarkup(<SummaryCard label="Drafts" value={-1} onSelect={() => undefined} />),
  ).toThrow();
});

test('status has explicit text and no automatic live announcement', () => {
  const html = renderToStaticMarkup(
    <StatusIndicator label="Completed" tone="success" icon="check" />,
  );
  expect(html).toContain('ant-tag');
  expect(html).toContain('mudra-status--success');
  expect(html).toContain('Completed');
  expect(html).not.toContain('aria-live');
  expect(html).not.toContain('role="status"');
});

test('five presets support status and emphasis text pairs', () => {
  for (const preset of presetNames) {
    const { colors } = resolveTheme(preset);
    expect(contrastRatio(colors.text, colors.accentSoft)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.success, colors.successTint)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.warning, colors.warningTint)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.error, colors.errorTint)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.info, colors.infoTint)).toBeGreaterThanOrEqual(4.5);
  }
});
