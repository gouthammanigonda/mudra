import { presetNames, type Preset } from '@mudra/design-tokens';
import { Button, Notice, StatusIndicator, Typography } from '../../shared/ui';
import { ThemeCard } from '../../shared/ui/theme-patterns/ThemeCard';
import {
  defaultPreference,
  preferenceName,
  samePreference,
  validSavedTheme,
  type AppearancePreference,
  type SavedTheme,
} from './appearanceModel';
import './appearance.scss';

type Props = {
  confirmed: AppearancePreference;
  pending: AppearancePreference | null;
  saved: readonly SavedTheme[];
  error?: string;
  onApply: (preference: AppearancePreference) => void;
  onCreate: (preset?: Preset) => void;
  onEdit: (theme: SavedTheme) => void;
  onRename: (theme: SavedTheme) => void;
  onDuplicate: (theme: SavedTheme) => void;
  onExport: (theme: SavedTheme) => void;
  onDelete: (theme: SavedTheme) => void;
  onImport: () => void;
  onProfile: () => void;
  onRefresh: () => void;
};

/** UI-022: caller owns confirmed state, write admission, revisions and persistence. */
export function AppearanceContent({
  confirmed,
  pending,
  saved,
  error,
  onApply,
  onCreate,
  onEdit,
  onRename,
  onDuplicate,
  onExport,
  onDelete,
  onImport,
  onProfile,
  onRefresh,
}: Props) {
  const busy = pending !== null;
  return (
    <section className="mudra-appearance" aria-label="Appearance settings">
      <header className="mudra-appearance-header">
        <Typography as="h1" role="page-title">
          Settings
        </Typography>
        <Typography as="p" role="supporting">
          Make Mudra feel like yours.
        </Typography>
        <nav className="mudra-appearance-tabs" aria-label="Settings sections">
          <Button label="Profile" variant="tertiary" disabled={busy} onClick={onProfile} />
          <span aria-current="page">Appearance</span>
        </nav>
      </header>
      <div className="mudra-appearance-built-in-heading">
        <div className="mudra-appearance-heading">
          <Typography as="h2" role="section-title">
            Built-in themes
          </Typography>
          <Button
            label="Follow system"
            variant="secondary"
            disabled={busy || confirmed.kind === 'system'}
            onClick={() => onApply({ kind: 'system' })}
          />
        </div>
        <section
          className="mudra-appearance-current mudra-appearance-confirmed"
          aria-label="Current appearance"
        >
          <p>Confirmed: {preferenceName(confirmed, saved)}</p>
          {pending ? (
            <p role="status">Applying {preferenceName(pending, saved)} — confirmation pending.</p>
          ) : (
            <StatusIndicator label="Confirmed" tone="success" />
          )}
          {error && <Notice title="Appearance could not be saved" tone="warning" message={error} />}
        </section>
      </div>
      <div className="mudra-theme-grid">
        {presetNames.map((preset) => {
          const preference = { kind: 'preset' as const, preset };
          return (
            <ThemeCard
              key={preset}
              name={preset}
              preset={preset}
              workspace
              active={samePreference(confirmed, preference)}
              disabled={busy}
              pending={pending !== null && samePreference(pending, preference)}
              onApply={() => onApply(preference)}
              onCustomize={() => onCreate(preset)}
            />
          );
        })}
      </div>
      <div className="mudra-appearance-heading">
        <Typography as="h2" role="section-title">
          Your custom themes
        </Typography>
        <div className="mudra-appearance-actions">
          <Button label="Create theme" icon="plus" disabled={busy} onClick={() => onCreate()} />
          <Button label="Import JSON" variant="secondary" disabled={busy} onClick={onImport} />
        </div>
      </div>
      <p>
        {saved.length} / 3 saved themes.{' '}
        {saved.length >= 3
          ? 'You can preview a new theme, but must free a slot before saving it.'
          : 'Create up to three custom themes from built-in presets.'}
      </p>
      {saved.length === 0 && (
        <div className="mudra-appearance-current">
          <p>No custom themes yet.</p>
          <Button
            label="Create from a preset"
            variant="secondary"
            disabled={busy}
            onClick={() => onCreate('Light')}
          />
        </div>
      )}
      <div className="mudra-theme-grid">
        {saved.map((theme) => {
          const preference = { kind: 'custom' as const, id: theme.id };
          if (!validSavedTheme(theme))
            return (
              <Notice
                key={theme.id}
                tone="warning"
                title={theme.name}
                message="This theme is invalid. Refresh settings to reconcile saved themes."
              />
            );
          return (
            <ThemeCard
              key={theme.id}
              name={theme.name}
              preset={theme.preset}
              workspace
              editable={theme.editable}
              active={samePreference(confirmed, preference)}
              disabled={busy}
              pending={pending !== null && samePreference(pending, preference)}
              onApply={() => onApply(preference)}
              onCustomize={() => onEdit(theme)}
              actions={[
                { id: 'rename', label: 'Rename', onSelect: () => onRename(theme) },
                { id: 'duplicate', label: 'Duplicate', onSelect: () => onDuplicate(theme) },
                { id: 'export', label: 'Export', onSelect: () => onExport(theme) },
                { id: 'delete', label: 'Delete', onSelect: () => onDelete(theme) },
              ]}
            />
          );
        })}
      </div>
      <div className="mudra-appearance-actions">
        <Button
          label="Reset application appearance to Light"
          variant="secondary"
          disabled={busy || samePreference(confirmed, defaultPreference)}
          onClick={() => onApply(defaultPreference)}
        />
        <Button label="Refresh settings" variant="secondary" disabled={busy} onClick={onRefresh} />
      </div>
    </section>
  );
}
