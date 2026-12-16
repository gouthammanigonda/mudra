import { theme as antTheme, type ThemeConfig } from 'antd';
import { getLinkColor } from '@mudra/design-tokens';
import type { ResolvedTheme } from './themeSelection';

/** The vendor layer consumes Mudra's resolved values, never a second palette. */
export function createAntTheme(resolved: ResolvedTheme, scopeKey: string): ThemeConfig {
  const { colors, typography, radius, density, editable, shadow } = resolved;
  const dark = resolved.preset === 'Dark' || resolved.preset === 'Afterglow';

  return {
    inherit: false,
    algorithm: dark ? antTheme.darkAlgorithm : antTheme.defaultAlgorithm,
    cssVar: { key: scopeKey },
    token: {
      colorPrimary: colors.primary,
      colorPrimaryHover: colors.primaryHover,
      colorPrimaryActive: colors.primaryPressed,
      colorPrimaryBg: colors.accentSoft,
      colorTextLightSolid: colors.onPrimary,
      colorText: colors.text,
      colorTextSecondary: colors.muted,
      colorTextDisabled: colors.muted,
      colorBgLayout: colors.canvas,
      colorBgContainer: colors.surface,
      colorBgElevated: colors.surface,
      colorBorder: colors.controlBorder,
      colorSplit: colors.separator,
      colorError: colors.error,
      colorWarning: colors.warning,
      colorSuccess: colors.success,
      colorInfo: colors.info,
      colorLink: getLinkColor(colors, 'surface'),
      colorLinkHover: getLinkColor(colors, 'surface'),
      colorLinkActive: getLinkColor(colors, 'surface'),
      fontFamily: typography.uiFamily,
      fontSize: editable.baseFontSize,
      lineHeight: typography.body.lineHeight / typography.body.size,
      borderRadius: radius.control,
      borderRadiusLG: radius.major,
      borderRadiusSM: radius.small,
      controlHeight: density.controlMinHeight,
      controlHeightSM: Math.max(32, density.controlMinHeight - 8),
      controlHeightLG: density.controlMinHeight + 8,
      boxShadow: shadow,
    },
    components: {
      Tag: {
        defaultBg: colors.accentSoft,
        defaultColor: colors.text,
        colorSuccess: colors.success,
        colorSuccessText: colors.success,
        colorSuccessBg: colors.successTint,
        colorWarning: colors.warning,
        colorWarningText: colors.warning,
        colorWarningBg: colors.warningTint,
        colorError: colors.error,
        colorErrorText: colors.error,
        colorErrorBg: colors.errorTint,
        colorInfo: colors.info,
        colorInfoText: colors.info,
        colorInfoBg: colors.infoTint,
      },
      Button: {
        primaryColor: colors.onPrimary,
        defaultColor: colors.secondary,
        defaultBg: colors.surface,
        defaultBorderColor: colors.controlBorder,
        defaultHoverBg: colors.secondaryHover,
        defaultHoverColor: colors.secondary,
        defaultHoverBorderColor: colors.controlBorder,
        defaultActiveBg: colors.secondaryPressed,
        defaultActiveColor: colors.secondary,
        defaultActiveBorderColor: colors.controlBorder,
        fontWeight: editable.emphasisWeight,
        primaryShadow: 'none',
        defaultShadow: 'none',
        dangerShadow: 'none',
      },
    },
  };
}
