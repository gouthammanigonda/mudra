import { getPresetEditableTheme } from '@mudra/design-tokens';
import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from '../../shared/theme/ThemeScope';
import { Button, Dialog, WorkspaceShell } from '../../shared/ui';
import { AppearanceContent } from './AppearanceContent';
import { defaultPreference, preferenceSelection, type SavedTheme } from './appearanceModel';
import {
  createThemeDraft,
  deleteLocalTheme,
  renameLocalTheme,
  saveLocalTheme,
  type LocalThemeState,
  type ThemeDraft,
} from './localThemeManagement';
import { ThemeNameDialog, ThemeStudioScreen, type NameIntent } from './ThemeStudioScreen';
import { ThemeImportDialog } from './ThemeImportDialog';
import { downloadThemeFile } from './themeFile';

const fixtures: readonly SavedTheme[] = [
  {
    id: 'sample-1',
    name: 'My Imprint',
    preset: 'Voltage',
    editable: { ...getPresetEditableTheme('Voltage') },
  },
  {
    id: 'sample-2',
    name: 'Night notes',
    preset: 'Dark',
    editable: { ...getPresetEditableTheme('Dark') },
  },
  {
    id: 'sample-3',
    name: 'Violet study',
    preset: 'Ultraviolet',
    editable: { ...getPresetEditableTheme('Ultraviolet') },
  },
];

function Flow({ count }: { count: number }) {
  const [current, setCurrent] = useState<LocalThemeState>({
    saved: fixtures.slice(0, count),
    confirmed: defaultPreference,
  });
  const [draft, setDraft] = useState<ThemeDraft | null>(null);
  const [intent, setIntent] = useState<NameIntent | null>(null);
  const [deleting, setDeleting] = useState<SavedTheme | null>(null);
  const [feedback, setFeedback] = useState('');
  const [importing, setImporting] = useState(false);
  return (
    <ThemeScope mode="registered" selection={preferenceSelection(current.confirmed, current.saved)}>
      <WorkspaceShell
        name="Alex Morgan"
        initials="AM"
        homeHref="#appearance"
        activeId="settings"
        items={[
          { id: 'dashboard', label: 'Dashboard', href: '#appearance', icon: 'grid' },
          { id: 'documents', label: 'Documents', href: '#appearance', icon: 'file' },
          { id: 'settings', label: 'Settings', href: '#appearance', icon: 'settings' },
        ]}
        accountActions={[
          {
            id: 'appearance',
            label: 'Appearance',
            onSelect: () => setFeedback('Appearance selected'),
          },
        ]}
      >
        {draft ? (
          <ThemeStudioScreen
            initial={draft}
            saved={current.saved}
            confirmed={current.confirmed}
            onBack={() => setDraft(null)}
            onSave={(candidate, apply) => {
              const result = saveLocalTheme(current, candidate, apply, crypto.randomUUID());
              if (!result.ok) return result.error;
              setCurrent(result.state);
              setDraft(null);
              setFeedback(
                apply ? 'Theme saved and applied in this preview.' : 'Theme saved in this preview.',
              );
              return '';
            }}
          />
        ) : (
          <AppearanceContent
            confirmed={current.confirmed}
            pending={null}
            saved={current.saved}
            onApply={(preference) =>
              setCurrent((previous) => ({ ...previous, confirmed: preference }))
            }
            onCreate={(preset) => setIntent({ kind: 'create', preset: preset ?? 'Light' })}
            onEdit={(theme) => setDraft({ ...theme, editable: { ...theme.editable } })}
            onRename={(theme) => setIntent({ kind: 'rename', source: theme })}
            onDuplicate={(theme) => setIntent({ kind: 'duplicate', source: theme })}
            onDelete={setDeleting}
            onExport={(theme) => {
              try {
                downloadThemeFile(theme);
                setFeedback('Local theme JSON download requested.');
              } catch {
                setFeedback('Theme export failed. Try again.');
              }
            }}
            onImport={() => setImporting(true)}
            onProfile={() => setFeedback('Profile requested')}
            onRefresh={() => setFeedback('Local preview refreshed')}
          />
        )}
        {importing && (
          <ThemeImportDialog
            saved={current.saved}
            onClose={() => setImporting(false)}
            onPreview={(imported) => {
              setImporting(false);
              setDraft(imported);
            }}
          />
        )}
        {intent && (
          <ThemeNameDialog
            intent={intent}
            saved={current.saved}
            onClose={() => setIntent(null)}
            onConfirm={(name, preset) => {
              if (intent.kind === 'rename') {
                const result = renameLocalTheme(current, intent.source.id, name);
                if (result.ok) setCurrent(result.state);
                else setFeedback(result.error);
              } else
                setDraft(
                  createThemeDraft(
                    name,
                    preset,
                    intent.kind === 'duplicate' ? intent.source : undefined,
                  ),
                );
              setIntent(null);
            }}
          />
        )}
        {deleting && (
          <Dialog title="Delete custom theme?" open onClose={() => setDeleting(null)}>
            <p>
              Delete {deleting.name}? If active, appearance returns to its base preset. This cannot
              be undone.
            </p>
            <div className="mudra-appearance-actions">
              <Button label="Cancel" variant="secondary" onClick={() => setDeleting(null)} />
              <Button
                label="Delete theme"
                variant="destructive"
                onClick={() => {
                  const result = deleteLocalTheme(current, deleting.id);
                  if (result.ok) setCurrent(result.state);
                  else setFeedback(result.error);
                  setDeleting(null);
                }}
              />
            </div>
          </Dialog>
        )}
        <p style={{ padding: 'var(--space-16)' }}>
          Local theme-management preview only — no account settings are persisted.
        </p>
        <p role="status">{feedback}</p>
      </WorkspaceShell>
    </ThemeScope>
  );
}
function Preview({ count }: { count: number }) {
  return <Flow key={count} count={count} />;
}
const meta = {
  title: 'Screens/UI-023 Theme Studio',
  component: Preview,
  args: { count: 2 },
  argTypes: { count: { control: 'select', options: [0, 2, 3] } },
} satisfies Meta<typeof Preview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Connected: Story = {};
export const FullSlots: Story = { args: { count: 3 } };
