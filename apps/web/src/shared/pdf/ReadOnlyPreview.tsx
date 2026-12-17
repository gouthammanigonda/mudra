import type { ReactNode } from 'react';
import { Button, Typography } from '../ui';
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
}: {
  controls: PreviewControls;
  children: ReactNode;
}) {
  return (
    <div className="mudra-read-preview">
      <div className="mudra-read-preview-stage" aria-label="Document preview">
        {children}
      </div>
      <div className="mudra-read-preview-tools" role="group" aria-label="Preview controls">
        <Button
          label="Zoom out"
          variant="secondary"
          disabled={controls.zoom <= 50}
          onClick={() => controls.onZoomChange(Math.max(50, controls.zoom - 25))}
        />
        <Typography as="span" role="metadata">
          {controls.zoom}%
        </Typography>
        <Button
          label="Zoom in"
          variant="secondary"
          disabled={controls.zoom >= 150}
          onClick={() => controls.onZoomChange(Math.min(150, controls.zoom + 25))}
        />
        <Button label="Fit" variant="secondary" onClick={controls.onFit} />
        <Button
          label="Previous page"
          variant="secondary"
          disabled={controls.page <= 1}
          onClick={() => controls.onPageChange(controls.page - 1)}
        />
        <Typography as="span" role="metadata">
          Page {controls.page} / {controls.pageCount}
        </Typography>
        <Button
          label="Next page"
          variant="secondary"
          disabled={controls.page >= controls.pageCount}
          onClick={() => controls.onPageChange(controls.page + 1)}
        />
      </div>
    </div>
  );
}
