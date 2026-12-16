import {
  Button,
  DataList,
  Icon,
  StatusIndicator,
  Typography,
  type Column,
  type StatusTone,
} from '../../../shared/ui';
import './dashboard.scss';

export type DocumentRow = {
  id: string;
  title: string;
  scope: 'Owned' | 'Received';
  status: string;
  tone: StatusTone;
  updatedAt: string;
  updatedLabel: string;
  action?: 'Resume' | 'Sign' | 'View';
};

function isRestrictedRecipientRow(row: DocumentRow) {
  return row.scope === 'Received' && (row.status === 'Cancelled' || row.status === 'Expired');
}

export function DocumentRows({
  label,
  rows,
  emptyMessage,
  onDocumentAction,
}: {
  label: string;
  rows: readonly DocumentRow[];
  emptyMessage: string;
  onDocumentAction: (row: DocumentRow) => void;
}) {
  const columns: readonly Column<DocumentRow>[] = [
    {
      key: 'document',
      label: 'Document',
      render: (row) => (
        <div className="mudra-dashboard-document">
          {!isRestrictedRecipientRow(row) && (
            <span className="mudra-dashboard-file-icon">
              <Icon name="file" size={24} />
            </span>
          )}
          <div>
            <strong>{row.title}</strong>
            {!isRestrictedRecipientRow(row) && (
              <Typography as="div" role="metadata">
                {row.scope} · PDF
              </Typography>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <StatusIndicator
          label={row.status}
          tone={row.tone}
          icon={
            row.tone === 'success'
              ? 'check'
              : row.tone === 'warning'
                ? 'clock'
                : row.tone === 'error'
                  ? 'warning'
                  : undefined
          }
        />
      ),
    },
    {
      key: 'updated',
      label: 'Updated',
      render: (row) =>
        isRestrictedRecipientRow(row) ? null : (
          <time dateTime={row.updatedAt}>{row.updatedLabel}</time>
        ),
    },
    {
      key: 'action',
      label: 'Action',
      render: (row) =>
        isRestrictedRecipientRow(row) ? null : row.action ? (
          <Button label={row.action} variant="secondary" onClick={() => onDocumentAction(row)} />
        ) : (
          <span>Unavailable</span>
        ),
    },
  ];

  return (
    <div className="mudra-document-rows">
      <DataList
        label={label}
        rows={rows}
        rowKey={(row) => row.id}
        columns={columns}
        emptyMessage={emptyMessage}
      />
    </div>
  );
}
