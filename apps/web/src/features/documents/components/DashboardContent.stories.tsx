import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import { WorkspaceShell } from '../../../shared/ui';
import type { CoreSpecimenProps } from '../../../shared/ui/specimens/CoreSpecimens';
import { DashboardContent, type DashboardState, type RecentDocument } from './DashboardContent';

const recent: RecentDocument[] = [
  {
    id: '1',
    title: 'Service agreement',
    scope: 'Received',
    status: 'Action required',
    tone: 'warning',
    updatedAt: '2026-12-15T04:11:00Z',
    updatedLabel: 'Today, 9:41 AM',
    action: 'Sign',
  },
  {
    id: '2',
    title: 'Offer letter',
    scope: 'Owned',
    status: 'Draft',
    tone: 'neutral',
    updatedAt: '2026-12-14T10:00:00Z',
    updatedLabel: 'Yesterday',
    action: 'Resume',
  },
  {
    id: '3',
    title: 'Rental agreement',
    scope: 'Owned',
    status: 'Awaiting signatures',
    tone: 'info',
    updatedAt: '2026-11-28T10:00:00Z',
    updatedLabel: 'Nov 28, 2026',
    action: 'View',
  },
  {
    id: '4',
    title: 'Mutual NDA',
    scope: 'Owned',
    status: 'Completed',
    tone: 'success',
    updatedAt: '2026-11-26T10:00:00Z',
    updatedLabel: 'Nov 26, 2026',
    action: 'View',
  },
  {
    id: '5',
    title: 'Project proposal',
    scope: 'Owned',
    status: 'Partially signed',
    tone: 'info',
    updatedAt: '2026-11-25T10:00:00Z',
    updatedLabel: 'Nov 25, 2026',
    action: 'View',
  },
];

type Props = CoreSpecimenProps & { scenario: 'populated' | 'empty' | 'loading' | 'unavailable' };

function DashboardPreview({ preset, density, scenario }: Props) {
  const [action, setAction] = useState('None');
  const empty = scenario === 'empty';
  const state: DashboardState =
    scenario === 'loading' || scenario === 'unavailable'
      ? { kind: scenario }
      : {
          kind: 'ready',
          counts: empty
            ? { actionRequired: 0, drafts: 0, active: 0, completed: 0 }
            : { actionRequired: 2, drafts: 4, active: 7, completed: 12 },
          recent: empty ? [] : recent,
        };
  return (
    <ThemeScope
      mode="preview"
      selection={{
        kind: 'custom',
        preset,
        editable: { ...getPresetEditableTheme(preset), density },
      }}
    >
      <WorkspaceShell
        name="Alex Morgan"
        initials="AM"
        homeHref="#dashboard"
        activeId="dashboard"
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
        <DashboardContent
          state={state}
          onNewDocument={() => setAction('New document')}
          onViewAll={() => setAction('View all')}
          onSelectSummary={(key) => setAction(key)}
          onDocumentAction={(row) => setAction(row.action + ': ' + row.title)}
          onRetry={() => setAction('Retry')}
        />
        <p role="status" className="mudra-visually-hidden">
          Preview action: {action}
        </p>
      </WorkspaceShell>
    </ThemeScope>
  );
}

const meta = {
  title: 'Screens/UI-006 Dashboard',
  component: DashboardPreview,
  args: { preset: 'Light', density: 'Default', scenario: 'populated' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
    scenario: { control: 'select', options: ['populated', 'empty', 'loading', 'unavailable'] },
  },
} satisfies Meta<typeof DashboardPreview>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Populated: Story = {};
export const Empty: Story = { args: { scenario: 'empty' } };
export const Loading: Story = { args: { scenario: 'loading' } };
export const Unavailable: Story = { args: { scenario: 'unavailable' } };
