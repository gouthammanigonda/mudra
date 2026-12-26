import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { FieldOverlay } from '../../../shared/pdf/PdfPatterns';
import '../../../shared/pdf/pdf-specimens.scss';
import { ThemeScope } from '../../../shared/theme/ThemeScope';
import { Button, Dialog, WorkspaceShell } from '../../../shared/ui';
import type { CoreSpecimenProps } from '../../../shared/ui/specimens/CoreSpecimens';
import {
  DocumentDetailsContent,
  type DetailAction,
  type DetailsState,
  type OwnerDetail,
} from './DocumentDetailsContent';

const base: OwnerDetail = {
  title: 'Service agreement',
  status: 'Awaiting signatures',
  tone: 'info',
  createdLabel: 'Nov 28, 2026',
  pageCount: 2,
  files: [{ id: '1', name: 'Service agreement.pdf', sizeLabel: '2.4 MB' }],
  recipients: [
    {
      id: '1',
      name: 'Alex Morgan',
      email: 'alex@example.invalid',
      role: 'signer',
      progress: 'Awaiting',
      delivery: 'Delivered',
    },
    {
      id: '2',
      name: 'Jamie Chen',
      email: 'jamie@example.invalid',
      role: 'signer',
      progress: 'Signed',
      delivery: 'Delivered',
    },
  ],
  completedSigners: 1,
  totalSigners: 2,
  activity: [
    {
      id: '1',
      summary: 'Jamie signed',
      actorLabel: 'Jamie Chen · Signer',
      occurredAt: '2026-11-28T10:00:00Z',
      timeLabel: 'Nov 28, 2026',
    },
    {
      id: '2',
      summary: 'Request sent',
      actorLabel: 'Document owner',
      occurredAt: '2026-11-28T09:00:00Z',
      timeLabel: 'Nov 28, 2026',
    },
  ],
  previewKind: 'placeholders',
  actions: ['Resend invitation', 'Duplicate', 'Cancel request'],
};

type Scenario = 'active' | 'completed' | 'draft' | 'loading' | 'unavailable';
type Props = CoreSpecimenProps & { scenario: Scenario };

function fixture(scenario: Scenario): DetailsState {
  if (scenario === 'loading' || scenario === 'unavailable') return { kind: scenario };
  if (scenario === 'completed') {
    return {
      kind: 'ready',
      detail: {
        ...base,
        status: 'Completed',
        tone: 'success',
        previewKind: 'final',
        completedSigners: 2,
        recipients: base.recipients.map((row) => ({ ...row, progress: 'Signed' })),
        actions: ['Download final PDF', 'Duplicate', 'Archive'],
      },
    };
  }
  if (scenario === 'draft') {
    return {
      kind: 'ready',
      detail: {
        ...base,
        status: 'Draft',
        tone: 'neutral',
        previewKind: 'placeholders',
        completedSigners: 0,
        recipients: [],
        activity: [],
        actions: ['Resume draft', 'Rename', 'Duplicate', 'Delete draft'],
      },
    };
  }
  return { kind: 'ready', detail: base };
}

function DetailsPreview({ preset, density, scenario }: Props) {
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [action, setAction] = useState('None');
  const [confirm, setConfirm] = useState<DetailAction | null>(null);
  const state = fixture(scenario);

  function select(next: DetailAction) {
    if (next === 'Cancel request' || next === 'Delete draft') setConfirm(next);
    else setAction(next);
  }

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
        accountActions={[{ id: 'logout', label: 'Log out', onSelect: () => setAction('Log out') }]}
      >
        <DocumentDetailsContent
          state={state}
          controls={{
            page,
            pageCount: 2,
            zoom,
            onPageChange: setPage,
            onZoomChange: setZoom,
            onFit: () => setZoom(100),
          }}
          preview={
            <div className="mudra-sample-paper" data-zoom={zoom}>
              <strong>SERVICE AGREEMENT</strong>
              <p>Synthetic sample · Page {page}</p>
              <p>Scope of services and illustrative terms.</p>
              <div className="mudra-sample-lines" aria-hidden="true" />
              {scenario === 'completed' ? (
                <p>Sample completed artifact · Alex Morgan</p>
              ) : (
                <FieldOverlay type="Signature" recipient={{ slot: 1, label: 'Alex' }} locked />
              )}
            </div>
          }
          onBack={() => setAction('Documents')}
          onAction={select}
          onRetry={() => setAction('Retry')}
        />
        <p role="status">Preview action: {action}</p>
        {confirm && (
          <Dialog
            title={confirm}
            open
            onClose={() => setConfirm(null)}
            footer={
              <>
                <Button
                  label="Keep document"
                  variant="secondary"
                  onClick={() => setConfirm(null)}
                />
                <Button
                  label="Confirm"
                  variant="destructive"
                  onClick={() => {
                    setAction(confirm);
                    setConfirm(null);
                  }}
                />
              </>
            }
          >
            <p>Confirm this action for the synthetic preview. No real document will change.</p>
          </Dialog>
        )}
      </WorkspaceShell>
    </ThemeScope>
  );
}

const scenarios = ['active', 'completed', 'draft', 'loading', 'unavailable'];
const meta = {
  title: 'Screens/UI-008 Document details',
  component: DetailsPreview,
  args: { preset: 'Light', density: 'Default', scenario: 'active' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
    scenario: { control: 'select', options: scenarios },
  },
} satisfies Meta<typeof DetailsPreview>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Active: Story = {};
export const Completed: Story = { args: { scenario: 'completed' } };
export const Draft: Story = { args: { scenario: 'draft' } };
export const Loading: Story = { args: { scenario: 'loading' } };
export const Unavailable: Story = { args: { scenario: 'unavailable' } };
