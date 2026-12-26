import { contrastRatio, presetNames, resolveTheme } from '@mudra/design-tokens';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import {
  Button,
  DocumentIllustration,
  Icon,
  Link,
  Typography,
  typographyRoles,
  typographyRoleSizes,
  typographySizes,
} from './index';

test('typography separates visual role from semantic heading level', () => {
  const html = renderToStaticMarkup(
    <Typography as="h3" role="page-title">
      Documents
    </Typography>,
  );
  expect(html).toMatch(/<h3[^>]*mudra-type--page-title[^>]*>Documents<\/h3>/);
  expect(html).toContain('ant-typography');
});

test('typography size aliases reuse approved roles without changing semantic elements', () => {
  expect(Object.keys(typographyRoleSizes).sort()).toEqual([...typographyRoles].sort());
  for (const [size, role] of Object.entries(typographySizes)) {
    expect(typographyRoleSizes[role]).toBe(size);
  }
  expect(
    renderToStaticMarkup(
      <Typography size="xl" as="h2">
        Documents
      </Typography>,
    ),
  ).toBe(
    renderToStaticMarkup(
      <Typography role="section-title" as="h2">
        Documents
      </Typography>,
    ),
  );
  expect(
    renderToStaticMarkup(
      <Typography size="xs" role="eyebrow" as="span">
        Workspace
      </Typography>,
    ),
  ).toContain('mudra-type--eyebrow');
  expect(() =>
    renderToStaticMarkup(
      <Typography size="xs" role="hero" as="h1">
        Mudra
      </Typography>,
    ),
  ).toThrow('Typography size must match its approved visual role');
});

test('icons and illustrations distinguish decorative from informative artwork', () => {
  expect(renderToStaticMarkup(<Icon name="file" />)).toContain('aria-hidden="true"');
  const informative = renderToStaticMarkup(<Icon name="check" label="Complete" />);
  expect(informative).toContain('role="img"');
  expect(informative).toContain('aria-label="Complete"');
  expect(renderToStaticMarkup(<DocumentIllustration />)).toContain('aria-hidden="true"');
  expect(() => renderToStaticMarkup(<Icon name="file" label=" " />)).toThrow();
});

test('buttons default to non-submit, icon-only actions have names, pending prevents activation', () => {
  const normal = renderToStaticMarkup(<Button label="Continue" />);
  expect(normal).toContain('ant-btn');
  expect(normal).toContain('type="button"');
  expect(normal).toContain('aria-label="Continue"');
  const icon = renderToStaticMarkup(<Button variant="icon" icon="more" label="Document actions" />);
  expect(icon).toContain('aria-label="Document actions"');
  const pending = renderToStaticMarkup(<Button label="Send" pendingLabel="Sending..." />);
  expect(pending).toContain('disabled=""');
  expect(pending).toContain('aria-busy="true"');
  expect(pending).toContain('aria-label="Sending..."');
  expect(pending).toContain('ant-btn-loading');
  expect(pending).toContain('Sending...');
  expect(() => renderToStaticMarkup(<Button label=" " />)).toThrow();
});

test('disabled links do not navigate and external new tabs isolate opener', () => {
  const disabled = renderToStaticMarkup(
    <Link href="/documents" label="Documents" background="canvas" disabled />,
  );
  expect(disabled).toContain('role="link"');
  expect(disabled).toContain('aria-disabled="true"');
  expect(disabled).not.toContain('href=');
  const external = renderToStaticMarkup(
    <Link href="https://example.com" label="Help" background="surface" external target="_blank" />,
  );
  expect(external).toContain('rel="noopener noreferrer"');
  expect(external).toContain('mudra-link--surface');
});

test('all canonical presets pass destructive hover label and boundary checks', () => {
  for (const preset of presetNames) {
    const { colors } = resolveTheme(preset);
    expect(contrastRatio(colors.error, colors.errorTint)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.error, colors.canvas)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(colors.error, colors.surface)).toBeGreaterThanOrEqual(3);
  }
});
