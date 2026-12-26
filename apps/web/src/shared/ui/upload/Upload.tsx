import { Progress } from 'antd';
import { useId, useRef, type DragEvent } from 'react';
import { Button } from '../Button';
import { Icon } from '../Icon';
import { StatusIndicator, type StatusTone } from '../display/StatusIndicator';

type DropzoneProps = {
  title: string;
  description: string;
  chooseLabel: string;
  accept: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
};

/** Selection only. The owning feature validates candidates and manages transfers. */
export function Dropzone({
  title,
  description,
  chooseLabel,
  accept,
  multiple = false,
  disabled = false,
  onFiles,
}: DropzoneProps) {
  const input = useRef<HTMLInputElement>(null);
  const descriptionId = useId();

  function select(files: FileList | null) {
    if (!disabled && files?.length) onFiles(Array.from(files));
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    select(event.dataTransfer.files);
  }

  return (
    <div
      className="mudra-dropzone"
      data-disabled={disabled || undefined}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
      }}
      onDrop={drop}
    >
      <Icon name="upload" size={24} />
      <strong>{title}</strong>
      <p id={descriptionId}>{description}</p>
      <input
        ref={input}
        type="file"
        hidden
        aria-label={chooseLabel}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = '';
          if (!disabled && files.length) onFiles(files);
        }}
      />
      <Button
        label={chooseLabel}
        variant="secondary"
        disabled={disabled}
        aria-describedby={descriptionId}
        onClick={() => input.current?.click()}
      />
    </div>
  );
}

type UploadState =
  | { kind: 'queued' }
  | { kind: 'uploading'; progress?: number }
  | { kind: 'processing' }
  | { kind: 'ready' }
  | { kind: 'failed'; message: string }
  | { kind: 'cancelled' };

export type UploadItem = {
  id: string;
  name: string;
  format: string;
  details?: string;
  state: UploadState;
};

const status: Record<UploadState['kind'], { label: string; tone: StatusTone }> = {
  queued: { label: 'Queued', tone: 'neutral' },
  uploading: { label: 'Uploading', tone: 'info' },
  processing: { label: 'Checking file', tone: 'info' },
  ready: { label: 'Ready', tone: 'success' },
  failed: { label: 'Failed', tone: 'error' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

type RowProps = {
  item: UploadItem;
  onCancel?: (id: string) => void;
  onRetry?: (id: string) => void;
  onPreview?: (id: string) => void;
  onRemove?: (id: string) => void;
  onMove?: (id: string, direction: 'up' | 'down') => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
};

/** The caller owns identity, ordering, validation, confirmation and transfer state. */
export function UploadRow({
  item,
  onCancel,
  onRetry,
  onPreview,
  onRemove,
  onMove,
  canMoveUp = false,
  canMoveDown = false,
}: RowProps) {
  const titleId = useId();
  const { state } = item;
  const busy = state.kind === 'queued' || state.kind === 'uploading';
  const retryable = state.kind === 'failed' || state.kind === 'cancelled';
  const ready = state.kind === 'ready';
  const progress = state.kind === 'uploading' ? state.progress : undefined;
  if (progress !== undefined && (!Number.isFinite(progress) || progress < 0 || progress > 100)) {
    throw new Error('Upload progress must be between 0 and 100');
  }

  return (
    <div className="mudra-upload-row" role="group" aria-labelledby={titleId}>
      <span className="mudra-upload-format" aria-hidden="true">
        {item.format}
      </span>
      <div className="mudra-upload-info">
        <strong id={titleId}>{item.name}</strong>
        {item.details && <span className="mudra-upload-details">{item.details}</span>}
        <StatusIndicator {...status[state.kind]} />
        {state.kind === 'uploading' && (
          <>
            {progress === undefined ? (
              // Native progress represents unknown totals without announcing a false percentage.
              <progress aria-label={`Upload progress for ${item.name}`} max={100} />
            ) : (
              <Progress
                aria-label={`Upload progress for ${item.name}`}
                percent={progress}
                status="normal"
              />
            )}
          </>
        )}
        {state.kind === 'failed' && <p className="mudra-upload-error">{state.message}</p>}
      </div>
      <div className="mudra-upload-actions">
        {busy && onCancel && (
          <Button label="Cancel" variant="secondary" onClick={() => onCancel(item.id)} />
        )}
        {retryable && onRetry && (
          <Button label="Retry" variant="secondary" onClick={() => onRetry(item.id)} />
        )}
        {ready && onPreview && (
          <Button label="Preview" variant="secondary" onClick={() => onPreview(item.id)} />
        )}
        {(ready || retryable) && onRemove && (
          <Button label="Remove" variant="tertiary" onClick={() => onRemove(item.id)} />
        )}
        {ready && onMove && (
          <>
            <Button
              label="Move up"
              variant="secondary"
              disabled={!canMoveUp}
              onClick={() => onMove(item.id, 'up')}
            />
            <Button
              label="Move down"
              variant="secondary"
              disabled={!canMoveDown}
              onClick={() => onMove(item.id, 'down')}
            />
          </>
        )}
      </div>
    </div>
  );
}
