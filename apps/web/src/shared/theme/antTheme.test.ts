import { getPresetEditableTheme, presetNames, resolveTheme } from '@mudra/design-tokens';
import { expect, test } from 'vitest';
import { createAntTheme } from './antTheme';

test('vendor theme maps canonical values for all five presets', () => {
  for (const preset of presetNames) {
    const resolved = resolveTheme(preset);
    const config = createAntTheme(resolved, preset);
    expect(config.inherit).toBe(false);
    expect(config.cssVar).toEqual({ key: preset });
    expect(config.token?.colorPrimary).toBe(resolved.colors.primary);
    expect(config.token?.colorTextBase).toBe(resolved.colors.text);
    expect(config.token?.colorBgBase).toBe(resolved.colors.surface);
    expect(config.token?.colorPrimaryHover).toBeUndefined();
    expect(config.token?.colorPrimaryActive).toBeUndefined();
    expect(config.token?.colorSuccess).toBe(resolved.colors.success);
    expect(config.token?.colorWarning).toBe(resolved.colors.warning);
    expect(config.token?.colorError).toBe(resolved.colors.error);
    expect(config.token?.colorInfo).toBe(resolved.colors.info);
    expect(config.token?.colorBgContainer).toBe(resolved.colors.surface);
    expect(config.components?.Select?.controlItemBgActiveHover).toBe(resolved.colors.accentSoft);
    expect(config.components?.Steps?.colorTextDescription).toBe(resolved.colors.muted);
    expect(config.components?.Tag?.defaultBg).toBe(resolved.colors.accentSoft);
    expect(config.components?.Tag?.colorSuccessBg).toBe(resolved.colors.successTint);
    expect(config.components?.Tag?.colorWarningBg).toBe(resolved.colors.warningTint);
    expect(config.components?.Tag?.colorErrorBg).toBe(resolved.colors.errorTint);
    expect(config.components?.Tag?.colorInfoBg).toBe(resolved.colors.infoTint);
    expect(config.components?.Button?.primaryColor).toBe(resolved.colors.onPrimary);
    expect(config.components?.Button?.defaultColor).toBe(resolved.colors.secondary);
    expect(config.components?.Button?.defaultHoverBg).toBeUndefined();
    expect(config.components?.Button?.defaultActiveBg).toBeUndefined();
  }
});

test('preview vendor configuration is independent of its active parent', () => {
  const active = createAntTheme(resolveTheme('Light'), 'active');
  const preview = createAntTheme(
    resolveTheme('Dark', {
      ...getPresetEditableTheme('Dark'),
      baseFontSize: 18,
      density: 'Comfortable',
      baseRadius: 16,
    }),
    'preview',
  );
  expect(active.cssVar).not.toEqual(preview.cssVar);
  expect(active.token?.fontSize).toBe(14);
  expect(preview.token?.fontSize).toBe(18);
  expect(preview.token?.borderRadius).toBe(16);
  expect(preview.token?.controlHeight).toBe(48);
});
