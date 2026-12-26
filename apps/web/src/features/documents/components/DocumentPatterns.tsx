import { Button as AntButton, ConfigProvider, Select } from 'antd';
import { useId } from 'react';
import { Field } from '../../../shared/ui/fields/Field';
import { labelSelectPopup } from '../../../shared/ui/fields/labelSelectPopup';
import {
  Button,
  DocumentIllustration,
  Icon,
  StatusIndicator,
  TextInput,
  Typography,
} from '../../../shared/ui';
import './document-patterns.scss';

export type RecipientRole = 'signer' | 'viewer';
export type RecipientDraft = {
  id: string;
  name: string;
  email: string;
  role: RecipientRole;
};

type RecipientProps = {
  recipient: RecipientDraft;
  label: string;
  assignment: string;
  errors?: { name?: string; email?: string; role?: string };
  disabled?: boolean;
  onNameChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onRoleRequest: (role: RecipientRole) => void;
  onRemoveRequest: () => void;
};

/** Role changes and removal are requests: the feature owns field reassignment/confirmation. */
export function RecipientEditor({
  recipient,
  label,
  assignment,
  errors,
  disabled,
  onNameChange,
  onEmailChange,
  onRoleRequest,
  onRemoveRequest,
}: RecipientProps) {
  const id = useId();
  return (
    <fieldset className="mudra-recipient-editor" disabled={disabled}>
      <legend>{label}</legend>
      <div className="mudra-recipient-fields">
        <TextInput
          label="Recipient name"
          value={recipient.name}
          onValueChange={onNameChange}
          error={errors?.name}
          disabled={disabled}
          required
        />
        <TextInput
          label="Email"
          kind="email"
          value={recipient.email}
          onValueChange={onEmailChange}
          error={errors?.email}
          disabled={disabled}
          required
        />
        <Field label="Role" required error={errors?.role} disabled={disabled}>
          {(attributes) => (
            <Select<string>
              id={attributes.id}
              aria-label="Role"
              popupRender={labelSelectPopup('Role')}
              transitionName=""
              aria-required={attributes.required}
              aria-invalid={attributes['aria-invalid']}
              aria-describedby={attributes['aria-describedby']}
              disabled={attributes.disabled}
              className="mudra-field-control mudra-antd-field"
              virtual={false}
              status={errors?.role ? 'error' : ''}
              options={[
                { value: 'signer', label: 'Signer' },
                { value: 'viewer', label: 'Viewer' },
              ]}
              value={recipient.role}
              onChange={(value) => {
                if (value === 'signer' || value === 'viewer') onRoleRequest(value);
              }}
            />
          )}
        </Field>
      </div>
      <div className="mudra-recipient-footer">
        <Typography as="span" role="metadata" id={id}>
          {assignment}
        </Typography>
        <Button
          label="Remove"
          variant="tertiary"
          disabled={disabled}
          aria-describedby={id}
          onClick={onRemoveRequest}
        />
      </div>
    </fieldset>
  );
}

type RecipientProgressProps = {
  name: string;
  email: string;
  role: RecipientRole;
  progress: string;
  delivery: string;
  deliveryFailed?: boolean;
  onResendRequest?: () => void;
};

/** Safe, authorized projections only; no delivery action inferred from status. */
export function RecipientProgress({
  name,
  email,
  role,
  progress,
  delivery,
  deliveryFailed,
  onResendRequest,
}: RecipientProgressProps) {
  const id = useId();
  return (
    <div className="mudra-recipient-progress" role="group" aria-labelledby={id}>
      <div className="mudra-recipient-identity">
        <strong id={id}>{name}</strong>
        <span>{email}</span>
      </div>
      <StatusIndicator label={role === 'signer' ? 'Signer' : 'Viewer'} />
      <StatusIndicator label={progress} />
      <StatusIndicator label={delivery} tone={deliveryFailed ? 'error' : 'neutral'} />
      {onResendRequest && (
        <Button label="Resend invitation" variant="secondary" onClick={onResendRequest} />
      )}
    </div>
  );
}

const summaryLabels = {
  actionRequired: 'Action required',
  drafts: 'Drafts',
  active: 'Active requests',
  completed: 'Completed',
} as const;
type SummaryKey = keyof typeof summaryLabels;
export type DashboardCounts = Record<SummaryKey, number>;

function countText(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('Dashboard counts must be nonnegative integers');
  }
  return String(value).padStart(2, '0');
}

/** Counts and navigation come from the authorized dashboard feature, never raw rows. */
export function DashboardSummary({
  counts,
  onSelect,
}: {
  counts: DashboardCounts;
  onSelect: (key: SummaryKey) => void;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <ConfigProvider
      theme={{
        cssVar: { key: `mudra-dashboard-${id}` },
        components: { Button: { defaultBg: 'var(--surface)', defaultColor: 'var(--text)' } },
      }}
    >
      <div className="mudra-dashboard-metrics" role="group" aria-label="Dashboard summary">
        <ConfigProvider
          theme={{
            cssVar: { key: `mudra-dashboard-action-${id}` },
            components: {
              Button: { defaultBg: 'var(--accent-soft)', defaultColor: 'var(--text)' },
            },
          }}
        >
          <AntButton
            htmlType="button"
            color="default"
            variant="outlined"
            className="mudra-dashboard-metric mudra-dashboard-metric--action"
            onClick={() => onSelect('actionRequired')}
          >
            <Typography as="span" role="eyebrow">
              ACTION REQUIRED
            </Typography>
            <Typography as="span" role="metric">
              {countText(counts.actionRequired)}
            </Typography>
            <span>Documents to sign</span>
            <span className="mudra-dashboard-review">
              Review documents <Icon name="arrow" size={16} />
            </span>
            <span className="mudra-dashboard-art">
              <DocumentIllustration />
            </span>
          </AntButton>
        </ConfigProvider>
        <div className="mudra-dashboard-small-metrics">
          {(['drafts', 'active', 'completed'] as const).map((key) => (
            <AntButton
              htmlType="button"
              color="default"
              variant="outlined"
              key={key}
              className="mudra-dashboard-metric"
              onClick={() => onSelect(key)}
            >
              <span>{summaryLabels[key]}</span>
              <Typography as="span" role="metric">
                {countText(counts[key])}
              </Typography>
            </AntButton>
          ))}
        </div>
      </div>
    </ConfigProvider>
  );
}

export type ActivityEntry = {
  id: string;
  summary: string;
  actorLabel: string;
  occurredAt: string;
  timeLabel: string;
  safeDetail?: string;
};

/** Read-only ordered owner projection. Authorization, sorting and redaction are server-owned. */
export function ActivityTimeline({ entries }: { entries: readonly ActivityEntry[] }) {
  if (entries.length === 0) return <p>No activity yet.</p>;
  return (
    <ol className="mudra-activity-timeline" aria-label="Activity timeline">
      {entries.map((entry) => (
        <li key={entry.id}>
          <strong>{entry.summary}</strong>
          <Typography as="span" role="metadata">
            {entry.actorLabel} · <time dateTime={entry.occurredAt}>{entry.timeLabel}</time>
          </Typography>
          {entry.safeDetail && (
            <Typography as="p" role="supporting">
              {entry.safeDetail}
            </Typography>
          )}
        </li>
      ))}
    </ol>
  );
}
