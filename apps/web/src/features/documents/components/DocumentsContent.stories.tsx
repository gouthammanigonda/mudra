import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import { WorkspaceShell } from '../../../shared/ui';
import type { CoreSpecimenProps } from '../../../shared/ui/specimens/CoreSpecimens';
import type { DocumentRow } from './DocumentRows';
import {
  DocumentsContent,
  initialDocumentFilters,
  type DocumentFilters,
  type DocumentsState,
} from './DocumentsContent';

type Fixture = DocumentRow & { created: string; archived: boolean };
const fixtures: Fixture[] = [
  {
    id: '1',
    title: 'Service agreement',
    scope: 'Received',
    status: 'Action required',
    tone: 'warning',
    updatedAt: '2026-12-15T04:11:00Z',
    updatedLabel: 'Today, 9:41 AM',
    created: '2026-12-12',
    archived: false,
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
    created: '2026-12-14',
    archived: false,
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
    created: '2026-11-28',
    archived: false,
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
    created: '2026-11-25',
    archived: false,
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
    created: '2026-11-23',
    archived: false,
    action: 'View',
  },
  {
    id: '6',
    title: 'Vendor contract',
    scope: 'Received',
    status: 'Expired',
    tone: 'error',
    updatedAt: '2026-11-22T10:00:00Z',
    updatedLabel: 'Nov 22, 2026',
    created: '2026-11-20',
    archived: false,
  },
  {
    id: '7',
    title: 'Archived agreement',
    scope: 'Owned',
    status: 'Completed',
    tone: 'success',
    updatedAt: '2026-11-21T10:00:00Z',
    updatedLabel: 'Nov 21, 2026',
    created: '2026-11-18',
    archived: true,
    action: 'View',
  },
];

// Storybook fixture adapter only: never imported by production routes or API modules.
// Date presets are anchored to the canonical sample date, not the viewer's current clock.
function fixturePage(filters: DocumentFilters, source: readonly Fixture[]): DocumentsState {
  const from =
    filters.date === 'Last 7 days'
      ? '2026-12-09'
      : filters.date === 'Last 30 days'
        ? '2026-11-16'
        : filters.from;
  const rows = source
    .filter(
      (row) =>
        (filters.scope === 'All' || row.scope === filters.scope) &&
        row.archived === filters.archived &&
        (!filters.archived || row.scope === 'Owned') &&
        (filters.status === 'All' || row.status === filters.status) &&
        row.title.toLowerCase().includes(filters.search.trim().toLowerCase()) &&
        (!from || row.created >= from) &&
        (!filters.to || row.created <= filters.to),
    )
    .sort((a, b) => {
      const result =
        filters.sort === 'Title A–Z'
          ? a.title.localeCompare(b.title)
          : filters.sort === 'Oldest first'
            ? a.updatedAt.localeCompare(b.updatedAt)
            : b.updatedAt.localeCompare(a.updatedAt);
      return result || a.id.localeCompare(b.id);
    });
  const start = (filters.page - 1) * filters.pageSize;
  return { kind: 'ready', rows: rows.slice(start, start + filters.pageSize), total: rows.length };
}

function extraFixture(index: number): Fixture {
  return {
    id: 'page-fixture-' + index,
    title: 'Sample draft ' + (index + 1),
    scope: 'Owned',
    status: 'Draft',
    tone: 'neutral',
    updatedAt: '2026-11-19T10:00:00Z',
    updatedLabel: 'Nov 19, 2026',
    created: '2026-11-19',
    archived: false,
    action: 'Resume',
  };
}

const paginationFixtures = [...fixtures, ...Array.from({ length: 6 }, (_, i) => extraFixture(i))];

type Scenario = 'populated' | 'paginated' | 'empty' | 'loading' | 'unavailable';
type Props = CoreSpecimenProps & { scenario: Scenario };

function previewState(scenario: Scenario, filters: DocumentFilters): DocumentsState {
  if (scenario === 'empty') return { kind: 'ready', rows: [], total: 0 };
  if (scenario === 'loading' || scenario === 'unavailable') return { kind: scenario };
  const source = scenario === 'paginated' ? paginationFixtures : fixtures;
  return fixturePage(filters, source);
}

function DocumentsPreview({ preset, density, scenario }: Props) {
  const [filters, setFilters] = useState(initialDocumentFilters);
  const [action, setAction] = useState('None');
  const state = previewState(scenario, filters);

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
        <DocumentsContent
          state={state}
          filters={filters}
          onFiltersChange={setFilters}
          onNewDocument={() => setAction('New document')}
          onDocumentAction={(row) => setAction(row.action + ': ' + row.title)}
          onRetry={() => setAction('Retry')}
        />
        <p role="status">Preview action: {action}</p>
      </WorkspaceShell>
    </ThemeScope>
  );
}

const scenarios = ['populated', 'paginated', 'empty', 'loading', 'unavailable'];

const meta = {
  title: 'Screens/UI-007 Documents',
  component: DocumentsPreview,
  args: { preset: 'Light', density: 'Default', scenario: 'populated' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
    scenario: { control: 'select', options: scenarios },
  },
} satisfies Meta<typeof DocumentsPreview>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Populated: Story = {};
export const Paginated: Story = { args: { scenario: 'paginated' } };
export const Empty: Story = { args: { scenario: 'empty' } };
export const Loading: Story = { args: { scenario: 'loading' } };
export const Unavailable: Story = { args: { scenario: 'unavailable' } };
