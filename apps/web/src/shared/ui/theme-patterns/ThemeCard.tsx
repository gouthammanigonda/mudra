import { resolveTheme, type Preset, type EditableTheme } from '@mudra/design-tokens';
import type { CSSProperties } from 'react';
import { getThemeVariables } from '../../styles/themeVariables';
import { Button, OverflowMenu, StatusIndicator, Typography, type OverflowAction } from '../index';
import './theme-patterns.scss';

type Props = {
  name: string;
  preset: Preset;
  editable?: EditableTheme;
  active: boolean;
  pending?: boolean;
  disabled?: boolean;
  onApply: () => void;
  onCustomize: () => void;
  actions?: readonly OverflowAction[];
};

export function ThemeCard({
  name,
  preset,
  editable,
  active,
  pending = false,
  disabled = false,
  onApply,
  onCustomize,
  actions,
}: Props) {
  const theme = resolveTheme(preset, editable);
  const custom = editable !== undefined;

  return (
    <article className="mudra-theme-card" aria-label={name + ' theme'}>
      <div className="mudra-theme-actions">
        <Typography as="h3" role="card-title">
          {name}
        </Typography>
        {active && <StatusIndicator label="Active" tone="success" />}
      </div>
      <p>{custom ? 'Based on ' + preset : 'Built-in preset'}</p>
      <div
        className="mudra-theme-thumbnail"
        style={getThemeVariables(theme) as CSSProperties}
        aria-hidden="true"
      >
        <div className="mudra-theme-mini-surface">
          <strong>Your next move.</strong>
          <span>New document</span>
        </div>
      </div>
      <div className="mudra-theme-actions">
        <Button
          label="Apply"
          disabled={active || pending || disabled || theme.contrastFailures.length > 0}
          {...(pending ? { pendingLabel: 'Applying…' } : {})}
          onClick={onApply}
        />
        <Button
          label={custom ? 'Edit' : 'Customize'}
          variant="secondary"
          disabled={disabled || pending}
          onClick={onCustomize}
        />
        {custom && actions && (
          <OverflowMenu
            label={'More actions for ' + name}
            actions={actions.map((action) => ({
              ...action,
              disabled: disabled || pending || Boolean(action.disabled),
            }))}
          />
        )}
      </div>
    </article>
  );
}
