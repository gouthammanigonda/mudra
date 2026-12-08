import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import { DateControl, ResponsiveFilters, Select, Typography, WorkspaceShell } from '../index';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

function WorkspaceExamples() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [action, setAction] = useState('None');
  return (
    <WorkspaceShell
      name="Alex Morgan"
      initials="AM"
      homeHref="#dashboard"
      activeId="documents"
      items={[
        { id: 'dashboard', label: 'Dashboard', href: '#dashboard', icon: 'grid' },
        { id: 'documents', label: 'Documents', href: '#documents', icon: 'file' },
        { id: 'settings', label: 'Settings', href: '#settings', icon: 'settings' },
      ]}
      accountActions={[
        { id: 'profile', label: 'Profile', onSelect: () => setAction('Profile') },
        { id: 'appearance', label: 'Appearance', onSelect: () => setAction('Appearance') },
        { id: 'logout', label: 'Log out', onSelect: () => setAction('Log out') },
      ]}
    >
      <Typography as="h1" role="page-title">
        Documents
      </Typography>
      <ResponsiveFilters
        label="Document filters"
        searchLabel="Search documents"
        query={query}
        onQueryChange={setQuery}
        onReset={() => {
          setQuery('');
          setStatus('all');
          setFrom('');
        }}
      >
        <Select
          label="Status"
          value={status}
          onValueChange={setStatus}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'draft', label: 'Draft' },
            { value: 'completed', label: 'Completed' },
          ]}
        />
        <DateControl label="Updated from" value={from} onValueChange={setFrom} />
      </ResponsiveFilters>
      <p role="status">Account action: {action}</p>
      <p>Filter: {status}</p>
    </WorkspaceShell>
  );
}

export function WorkspaceSpecimens({ preset, density }: CoreSpecimenProps) {
  return (
    <ThemeScope
      mode="preview"
      selection={{
        kind: 'custom',
        preset,
        editable: { ...getPresetEditableTheme(preset), density },
      }}
    >
      <WorkspaceExamples />
    </ThemeScope>
  );
}

const meta = {
  title: 'Navigation/Workspace shell',
  component: WorkspaceSpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof WorkspaceSpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
