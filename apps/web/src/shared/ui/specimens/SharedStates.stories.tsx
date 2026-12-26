import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import {
  Button,
  Card,
  ContentState,
  LoadingState,
  Notice,
  Typography,
  WorkspaceShell,
} from '../index';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

/** UI-026 is a synthetic presentation review, not an actual document operation. */
function SharedStatesPreview({ preset, density }: CoreSpecimenProps) {
  const [action, setAction] = useState('');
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
        homeHref="#shared-states"
        activeId="documents"
        items={[
          { id: 'dashboard', label: 'Dashboard', href: '#shared-states', icon: 'grid' },
          { id: 'documents', label: 'Documents', href: '#shared-states', icon: 'file' },
          { id: 'settings', label: 'Settings', href: '#shared-states', icon: 'settings' },
        ]}
        accountActions={[
          {
            id: 'profile',
            label: 'Profile',
            onSelect: () => setAction('Synthetic profile action'),
          },
        ]}
      >
        <div className="mudra-shared-states" id="shared-states">
          <header>
            <Typography as="h1" role="page-title">
              Shared states
            </Typography>
            <p>Reusable loading, empty and error examples for the application.</p>
          </header>
          <Card title="Loading">
            <div className="mudra-shared-states-loading">
              <LoadingState label="Loading document list">
                {[1, 2, 3].map((row) => (
                  <div className="mudra-shared-state-row" key={row} aria-hidden="true">
                    <span className="mudra-shared-state-file" />
                    <div className="mudra-shared-state-lines">
                      <span />
                      <span />
                    </div>
                  </div>
                ))}
              </LoadingState>
            </div>
          </Card>
          <Card title="Empty documents">
            <ContentState
              kind="empty"
              title="Nothing here yet."
              message="Your next move starts with a document."
              action={{
                label: 'New document',
                onSelect: () => setAction('Synthetic new document requested'),
              }}
            />
          </Card>
          <Card title="Recoverable error">
            <Notice
              tone="error"
              title="Could not load documents"
              message="Check your connection and try again."
            />
            <Button
              label="Try again"
              variant="secondary"
              onClick={() => setAction('Synthetic retry requested')}
            />
          </Card>
          <Card title="Success and warning">
            <Notice
              tone="success"
              title="Draft saved (example)"
              message="Your changes are up to date. No actual draft was saved in this specimen."
            />
            <Notice
              tone="warning"
              title="Action needed"
              message="Review the required fields before continuing."
            />
          </Card>
          <p role="status">{action}</p>
        </div>
      </WorkspaceShell>
    </ThemeScope>
  );
}

const meta = {
  title: 'Screens/UI-026 Shared states',
  component: SharedStatesPreview,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof SharedStatesPreview>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Examples: Story = {};
