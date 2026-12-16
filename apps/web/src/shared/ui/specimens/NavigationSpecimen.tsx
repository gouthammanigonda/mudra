import { getPresetEditableTheme } from '@mudra/design-tokens';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import { Button, NavigationList, SegmentedControl, Stepper, Tabs, Typography } from '../index';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

export function NavigationSpecimens({ preset, density, family }: CoreSpecimenProps) {
  const Container = family ? 'div' : 'main';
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
      <Container className={family ? 'mudra-specimens mudra-specimens--single' : 'mudra-specimens'}>
        {!family && (
          <Typography as="h1" role="page-title">
            Navigation components
          </Typography>
        )}
        {(!family || family === 'CMP-13') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-13">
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
        )}
        {(!family || family === 'CMP-14') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-14">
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
        )}
        {(!family || family === 'CMP-15') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-15">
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
        )}
      </Container>
    </ThemeScope>
  );
}
