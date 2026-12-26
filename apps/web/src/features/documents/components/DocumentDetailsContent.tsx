import { Tabs } from 'antd';
import { useState, type ReactNode } from 'react';
import { ReadOnlyPreview, type PreviewControls } from '../../../shared/pdf/ReadOnlyPreview';
import { namedTabBar } from '../../../shared/ui/navigation/namedTabBar';
import {
  Button,
  ContentState,
  LoadingState,
  OverflowMenu,
  StatusIndicator,
  Typography,
  type StatusTone,
} from '../../../shared/ui';
import { ActivityTimeline, RecipientProgress, type ActivityEntry } from './DocumentPatterns';
import './dashboard.scss';
import './document-details.scss';

export type DetailAction =
  | 'Resume draft'
  | 'Rename'
  | 'Duplicate'
  | 'Cancel request'
  | 'Delete draft'
  | 'Archive'
  | 'Restore'
  | 'Retry finalization'
  | 'Resend invitation'
  | 'Download final PDF';

export type OwnerDetail = {
  title: string;
  status: string;
  tone: StatusTone;
  createdLabel: string;
  pageCount: number;
  files: readonly { id: string; name: string; sizeLabel: string }[];
  recipients: readonly {
    id: string;
    name: string;
    email: string;
    role: 'signer' | 'viewer';
    progress: string;
    delivery: string;
    deliveryFailed?: boolean;
  }[];
  completedSigners: number;
  totalSigners: number;
  activity: readonly ActivityEntry[];
  previewKind: 'original' | 'placeholders' | 'final';
  actions: readonly DetailAction[];
};

export type DetailsState =
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'ready'; detail: OwnerDetail };

/** Owner-only projection. The route must supply the authorized detail and handle confirmations. */
export function DocumentDetailsContent({
  state,
  controls,
  preview,
  onBack,
  onAction,
  onRetry,
}: {
  state: DetailsState;
  controls: PreviewControls;
  preview: ReactNode;
  onBack: () => void;
  onAction: (action: DetailAction) => void;
  onRetry: () => void;
}) {
  const [tab, setTab] = useState('overview');

  if (state.kind !== 'ready') {
    return state.kind === 'loading' ? (
      <LoadingState label="Loading document…" />
    ) : (
      <ContentState
        kind="unavailable"
        title="Document unavailable"
        message="This document could not be opened."
        action={{ label: 'Retry', onSelect: onRetry }}
      />
    );
  }

  const detail = state.detail;
  const completed = detail.status === 'Completed' && detail.previewKind === 'final';
  const actions = detail.actions.filter((action) => action !== 'Download final PDF' || completed);
  const primaryActions = [
    'Resume draft',
    'Download final PDF',
    'Resend invitation',
    'Retry finalization',
  ];
  const primary = actions.find((action) => primaryActions.includes(action));
  const other = actions.filter((action) => action !== primary);

  return (
    <div className="mudra-dashboard-content">
      <header className="mudra-dashboard-heading">
        <div>
          <Typography as="h1" role="page-title">
            {detail.title}
          </Typography>
          <Typography as="p" role="supporting">
            Document details · Owned
          </Typography>
        </div>
        <Button label="← Documents" variant="secondary" onClick={onBack} />
      </header>
      <div className="mudra-detail-columns">
        <section className="mudra-detail-panel" aria-label="Document preview">
          <div className="mudra-dashboard-heading">
            <Typography as="h2" role="section-title">
              Document preview
            </Typography>
            <StatusIndicator label={detail.status} tone={detail.tone} />
          </div>
          {detail.previewKind === 'final' && !completed ? (
            <p>Document preview unavailable.</p>
          ) : (
            <ReadOnlyPreview controls={controls} compact>
              {preview}
            </ReadOnlyPreview>
          )}
        </section>
        <section className="mudra-detail-panel" aria-label="Request information">
          <Tabs
            renderTabBar={namedTabBar('Document information')}
            destroyOnHidden
            activeKey={tab}
            onChange={setTab}
            items={[
              {
                key: 'overview',
                label: 'Overview',
                children: (
                  <div className="mudra-detail-stack">
                    <Typography as="h2" role="section-title">
                      Request overview
                    </Typography>
                    <Typography as="p" role="metadata">
                      Created {detail.createdLabel} · {detail.files.length} files ·{' '}
                      {detail.pageCount} pages
                    </Typography>
                    <div className="mudra-detail-progress">
                      <strong>Signing progress</strong>
                      <progress
                        aria-label="Signing progress"
                        max={Math.max(1, detail.totalSigners)}
                        value={detail.completedSigners}
                      />
                      <span>
                        {detail.completedSigners} of {detail.totalSigners} signers completed
                      </span>
                    </div>
                    <Typography as="h3" role="card-title">
                      Recipients
                    </Typography>
                    {detail.recipients.map(({ id, ...recipient }) => (
                      <RecipientProgress key={id} {...recipient} />
                    ))}
                    <Typography as="h3" role="card-title">
                      Original files
                    </Typography>
                    <ul className="mudra-detail-files">
                      {detail.files.map((file) => (
                        <li key={file.id}>
                          {file.name} · {file.sizeLabel}
                        </li>
                      ))}
                    </ul>
                    <div className="mudra-detail-actions">
                      {primary && <Button label={primary} onClick={() => onAction(primary)} />}
                      {other.length > 0 && (
                        <OverflowMenu
                          label="Document actions"
                          actions={other.map((action) => ({
                            id: action,
                            label: action,
                            onSelect: () => onAction(action),
                          }))}
                        />
                      )}
                    </div>
                  </div>
                ),
              },
              {
                key: 'activity',
                label: 'Activity',
                children: <ActivityTimeline entries={detail.activity} />,
              },
            ]}
          />
        </section>
      </div>
    </div>
  );
}
