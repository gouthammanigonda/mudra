import { getPresetEditableTheme } from '@mudra/design-tokens';
import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from '../../shared/theme/ThemeScope';
import { Button, WorkspaceShell } from '../../shared/ui';
import { AppearanceContent } from './AppearanceContent';
import {
  defaultPreference,
  preferenceSelection,
  type AppearancePreference,
  type SavedTheme,
} from './appearanceModel';

const saved: readonly SavedTheme[] = [
  {
    id: 'example',
    name: 'My Imprint',
    preset: 'Voltage',
    editable: { ...getPresetEditableTheme('Voltage') },
  },
  {
    id: 'night',
    name: 'Night notes',
    preset: 'Dark',
    editable: { ...getPresetEditableTheme('Dark') },
  },
  {
    id: 'violet',
    name: 'Violet study',
    preset: 'Ultraviolet',
    editable: { ...getPresetEditableTheme('Ultraviolet') },
  },
];
function Preview({ count }: { count: number }) {
  const themes = saved.slice(0, count);
  const [confirmed, setConfirmed] = useState<AppearancePreference>(defaultPreference);
  const [pending, setPending] = useState<AppearancePreference | null>(null);
  const [error, setError] = useState('');
  const [action, setAction] = useState('');
  function apply(preference: AppearancePreference) {
    if (pending) return;
    setError('');
    setPending(preference);
  }
  return (
    <ThemeScope mode="registered" selection={preferenceSelection(pending ?? confirmed, themes)}>
      <WorkspaceShell
        name="Alex Morgan"
        initials="AM"
        homeHref="#appearance"
        activeId="settings"
        items={[
          { id: 'dashboard', label: 'Dashboard', href: '#dashboard', icon: 'grid' },
          { id: 'documents', label: 'Documents', href: '#documents', icon: 'file' },
          { id: 'settings', label: 'Settings', href: '#appearance', icon: 'settings' },
        ]}
        accountActions={[
          { id: 'profile', label: 'Profile', onSelect: () => setAction('Profile requested') },
          {
            id: 'appearance',
            label: 'Appearance',
            onSelect: () => setAction('Appearance requested'),
          },
        ]}
      >
        <AppearanceContent
          confirmed={confirmed}
          pending={pending}
          saved={themes}
          error={error}
          onApply={apply}
          onCreate={(preset) => setAction('Create draft requested' + (preset ? ': ' + preset : ''))}
          onEdit={(theme) => setAction('Edit requested: ' + theme.name)}
          onRename={(theme) => setAction('Rename requested: ' + theme.name)}
          onDuplicate={(theme) => setAction('Duplicate draft requested: ' + theme.name)}
          onExport={(theme) => setAction('Export requested: ' + theme.name)}
          onDelete={(theme) => setAction('Delete confirmation requested: ' + theme.name)}
          onImport={() => setAction('Import requested')}
          onProfile={() => setAction('Profile requested')}
          onRefresh={() => setAction('Refresh requested')}
        />
        <aside aria-label="Synthetic appearance controls" style={{ padding: 'var(--space-16)' }}>
          <p>
            In-memory preview only. No account settings are persisted. Theme management actions are
            presentation callbacks.
          </p>
          <Button
            label="Simulate confirmation"
            disabled={!pending}
            onClick={() => {
              if (pending) setConfirmed(pending);
              setPending(null);
            }}
          />
          <Button
            label="Simulate save failure"
            disabled={!pending}
            onClick={() => {
              setPending(null);
              setError('Previous confirmed appearance restored. Try again.');
            }}
          />
          <p role="status">{action}</p>
        </aside>
      </WorkspaceShell>
    </ThemeScope>
  );
}
const meta = {
  title: 'Screens/UI-022 Appearance settings',
  component: Preview,
  args: { count: 2 },
  argTypes: { count: { control: 'select', options: [0, 2, 3] } },
} satisfies Meta<typeof Preview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Populated: Story = {};
export const Empty: Story = { args: { count: 0 } };
export const Full: Story = { args: { count: 3 } };
