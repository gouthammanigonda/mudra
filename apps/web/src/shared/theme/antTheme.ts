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
      // Seed colors generate AntD's interaction states.
      colorPrimary: colors.primary,
      colorTextBase: colors.text,
      colorBgBase: colors.surface,
      colorPrimaryBg: colors.accentSoft,
      colorTextLightSolid: colors.onPrimary,
      colorText: colors.text,
      colorTextSecondary: colors.muted,
      colorBgLayout: colors.canvas,
      colorBgContainer: colors.surface,
      colorBgElevated: colors.surface,
      colorBorder: colors.controlBorder,
      colorError: colors.error,
      colorErrorBg: colors.errorTint,
      colorWarning: colors.warning,
      colorSuccess: colors.success,
      colorInfo: colors.info,
      colorLink: getLinkColor(colors, 'surface'),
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
      Skeleton: { paragraphLiHeight: 16, blockRadius: radius.small },
      Card: {
        borderRadiusLG: radius.card,
        bodyPadding: 16,
        colorBorderSecondary: colors.separator,
      },
      // Enabled password-reveal text must meet the approved contrast threshold.
      Input: { colorIcon: colors.muted },
      // A selected and active option must retain the validated accent/text contrast.
      Select: { controlItemBgActiveHover: colors.accentSoft },
      // Upcoming step labels remain readable even when they cannot be visited.
      Steps: { colorTextDescription: colors.muted },
      // Tooltip text must contrast with its inverted surface in every preset.
      Tooltip: { colorBgSpotlight: colors.text, colorTextLightSolid: colors.surface },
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
      // Secondary and on-primary are explicit Mudra roles, not state overrides.
      Button: {
        primaryColor: colors.onPrimary,
        defaultColor: colors.secondary,
        fontWeight: editable.emphasisWeight,
      },
    },
  };
}
