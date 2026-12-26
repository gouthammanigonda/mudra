import type { ReactNode } from 'react';
import { Button, Typography, type IconName } from '../ui';
import './read-only-preview.scss';

export type PreviewControls = {
  page: number;
  pageCount: number;
  zoom: number;
  onPageChange: (page: number) => void;
  onZoomChange: (zoom: number) => void;
  onFit: () => void;
};

/** The owning feature supplies authorized pages; this frame never fetches PDF content. */
export function ReadOnlyPreview({
  controls,
  children,
  compact = false,
}: {
  controls: PreviewControls;
  children: ReactNode;
  compact?: boolean;
}) {
  function control(label: string, icon: IconName, disabled: boolean, onClick: () => void) {
    return compact ? (
      <Button label={label} variant="icon" icon={icon} disabled={disabled} onClick={onClick} />
    ) : (
      <Button label={label} variant="secondary" disabled={disabled} onClick={onClick} />
    );
  }

  const pageLabel = (
    <Typography as="span" role="metadata">
      Page {controls.page} / {controls.pageCount}
    </Typography>
  );

  return (
    <div className="mudra-read-preview">
      <div className="mudra-read-preview-stage" aria-label="Document preview">
        {children}
      </div>
      <div className="mudra-read-preview-tools" role="group" aria-label="Preview controls">
        {control('Zoom out', 'minus', controls.zoom <= 50, () =>
          controls.onZoomChange(Math.max(50, controls.zoom - 25)),
        )}
        <Typography as="span" role="metadata">
          {controls.zoom}%
        </Typography>
        {control('Zoom in', 'plus', controls.zoom >= 150, () =>
          controls.onZoomChange(Math.min(150, controls.zoom + 25)),
        )}
        <Button label="Fit" variant="secondary" onClick={controls.onFit} />
        {compact && pageLabel}
        {control('Previous page', 'chevronLeft', controls.page <= 1, () =>
          controls.onPageChange(controls.page - 1),
        )}
        {!compact && pageLabel}
        {control('Next page', 'chevron', controls.page >= controls.pageCount, () =>
          controls.onPageChange(controls.page + 1),
        )}
      </div>
    </div>
  );
}
