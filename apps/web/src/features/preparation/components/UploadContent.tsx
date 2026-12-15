import type { ReactNode } from 'react';
import { ReadOnlyPreview, type PreviewControls } from '../../../shared/pdf/ReadOnlyPreview';
import {
  Button,
  Dropzone,
  Notice,
  Stepper,
  Typography,
  UploadRow,
  type UploadItem,
} from '../../../shared/ui';
import './upload-screen.scss';

type UploadLimits = {
  maxPdfBytesPerRequest: number;
  maxPdfFilesPerRequest: number;
  maxPdfPagesPerRequest: number;
};

type Props = {
  limits: UploadLimits | null;
  items: readonly UploadItem[];
  controls: PreviewControls;
  preview: ReactNode;
  canContinue: boolean;
  busy?: boolean;
  onFiles: (files: File[]) => void;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onPreview: (id: string) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, direction: 'up' | 'down') => void;
  onBack: () => void;
  onSaveExit: () => void;
  onContinue: () => void;
};

/** UI-010 presentation only. Admission, transfers and draft persistence are feature-owned. */
export function UploadContent({
  limits,
  items,
  controls,
  preview,
  canContinue,
  busy = false,
  onFiles,
  onCancel,
  onRetry,
  onPreview,
  onRemove,
  onMove,
  onBack,
  onSaveExit,
  onContinue,
}: Props) {
  const ready = items.length > 0 && items.every((item) => item.state.kind === 'ready');
  const hasLimits = limits !== null;
  const available = !busy && hasLimits && items.length < limits.maxPdfFilesPerRequest;
  const sizeLabel = limits ? String(limits.maxPdfBytesPerRequest / 1_000_000) + ' MB' : '';

  return (
    <div className="mudra-upload-screen">
      <header className="mudra-preparation-header">
        <div className="mudra-preparation-brand">
          <span className="mudra-preparation-wordmark">
            mudra<span>.</span>
          </span>
          <span>New document</span>
        </div>
        <Stepper
          label="Preparation steps"
          steps={[
            { id: 'upload', label: 'Upload', state: 'active' },
            { id: 'recipients', label: 'Recipients', state: 'upcoming' },
            { id: 'prepare', label: 'Prepare', state: 'upcoming' },
            { id: 'send', label: 'Send', state: 'upcoming' },
          ]}
        />
        <Button label="Save & exit" variant="secondary" onClick={onSaveExit} />
      </header>
      <main className="mudra-upload-screen-main">
        <div>
          <Typography as="h1" role="page-title">
            Add your documents
          </Typography>
          {limits && (
            <Typography as="p" role="supporting">
              Upload up to {limits.maxPdfFilesPerRequest} PDF files, {sizeLabel} combined and{' '}
              {limits.maxPdfPagesPerRequest} pages.
            </Typography>
          )}
        </div>
        {!limits && (
          <Notice
            tone="warning"
            title="Upload limits unavailable"
            message="Try again when the configuration can be loaded."
          />
        )}
        <div className="mudra-upload-screen-columns">
          <section className="mudra-upload-screen-panel" aria-label="Upload PDFs">
            <Typography as="h2" role="section-title">
              Upload PDFs
            </Typography>
            <Dropzone
              title="Drag and drop PDF files"
              description={limits ? 'PDF only · ' + sizeLabel + ' combined' : 'Upload unavailable'}
              chooseLabel="Browse files"
              accept="application/pdf,.pdf"
              multiple
              disabled={!available}
              onFiles={onFiles}
            />
            <Typography as="h3" role="card-title">
              Files ({items.length}
              {limits ? '/' + limits.maxPdfFilesPerRequest : ''})
            </Typography>
            {items.length === 0 && <p>No files selected.</p>}
            {items.map((item, index) => (
              <UploadRow
                key={item.id}
                item={item}
                onCancel={onCancel}
                onRetry={onRetry}
                onPreview={onPreview}
                onRemove={onRemove}
                onMove={onMove}
                canMoveUp={index > 0}
                canMoveDown={index < items.length - 1}
              />
            ))}
          </section>
          <section className="mudra-upload-screen-panel" aria-label="Preview">
            <Typography as="h2" role="section-title">
              Preview
            </Typography>
            {items.some((item) => item.state.kind === 'ready') ? (
              <ReadOnlyPreview controls={controls}>{preview}</ReadOnlyPreview>
            ) : (
              <p>Select a ready PDF to preview it.</p>
            )}
          </section>
        </div>
        <footer className="mudra-upload-screen-footer">
          <Button label="Back" variant="secondary" onClick={onBack} />
          <Button
            label="Add recipients"
            icon="arrow"
            disabled={busy || !hasLimits || !ready || !canContinue}
            onClick={onContinue}
          />
        </footer>
      </main>
    </div>
  );
}
