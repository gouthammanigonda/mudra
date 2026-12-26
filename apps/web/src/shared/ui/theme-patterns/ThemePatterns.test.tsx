import { getPresetEditableTheme } from '@mudra/design-tokens';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { ThemeCard } from './ThemeCard';
import { getColorDrafts, isThemeHex } from './ThemeStudio';

test('active preset cannot be applied again', () => {
  const html = renderToStaticMarkup(
    <ThemeCard
      name="Light"
      preset="Light"
      active
      onApply={() => undefined}
      onCustomize={() => undefined}
    />,
  );
  expect(html).toContain('Active');
  expect(html).toMatch(/<button(?=[^>]*\bdisabled="")(?=[^>]*\baria-label="Apply")[^>]*>/);
});

test('draft colors preserve all editable keys and reject incomplete hex', () => {
  const values = getPresetEditableTheme('Light');
  const drafts = getColorDrafts(values);
  expect(Object.keys(drafts)).toHaveLength(13);
  expect(drafts.primary).toBe(values.primary);
  expect(isThemeHex('#ABC')).toBe(false);
  expect(isThemeHex('#AABBCC')).toBe(true);
});
