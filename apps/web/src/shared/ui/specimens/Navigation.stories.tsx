import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import { Button, NavigationList, SegmentedControl, Stepper, Tabs, Typography } from '../index';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

export function NavigationSpecimens({ preset, density }: CoreSpecimenProps) {
  const [tab, setTab] = useState('profile');
  const [filter, setFilter] = useState('all');
  const [collapsed, setCollapsed] = useState(false);
  const [visited, setVisited] = useState('None');
  return (
    <ThemeScope
      mode="preview"
      selection={{
        kind: 'custom',
        preset,
        editable: { ...getPresetEditableTheme(preset), density },
      }}
    >
      <main className="mudra-specimens">
        <Typography as="h1" role="page-title">
          Navigation components
        </Typography>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-13 Tabs and segmented control
          </Typography>
          <Tabs
            label="Settings tabs"
            value={tab}
            onValueChange={setTab}
            items={[
              { value: 'profile', label: 'Profile', panel: 'Profile details' },
              { value: 'appearance', label: 'Appearance', panel: 'Appearance settings' },
              { value: 'unavailable', label: 'Unavailable tab', disabled: true, panel: null },
            ]}
          />
          <SegmentedControl
            label="Document scope"
            value={filter}
            onValueChange={setFilter}
            items={[
              { value: 'all', label: 'All' },
              { value: 'owned', label: 'Owned' },
              { value: 'received', label: 'Received' },
            ]}
          />
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-14 Navigation list
          </Typography>
          <Button
            label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            variant="secondary"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((value) => !value)}
          />
          <NavigationList
            label="Workspace"
            collapsed={collapsed}
            activeId="documents"
            items={[
              { id: 'dashboard', label: 'Dashboard', href: '#dashboard', icon: 'grid' },
              { id: 'documents', label: 'Documents', href: '#documents', icon: 'file' },
              { id: 'settings', label: 'Settings', href: '#settings', icon: 'settings' },
            ]}
          />
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-15 Preparation stepper
          </Typography>
          <Stepper
            label="Preparation steps"
            onStepChange={setVisited}
            steps={[
              { id: 'upload', label: 'Upload', state: 'completed', canVisit: true },
              { id: 'recipients', label: 'Recipients', state: 'error', canVisit: true },
              { id: 'prepare', label: 'Prepare', state: 'active' },
              { id: 'send', label: 'Send', state: 'upcoming' },
            ]}
          />
          <p role="status">Requested step: {visited}</p>
        </section>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Navigation/Primitives',
  component: NavigationSpecimens,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof NavigationSpecimens>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
