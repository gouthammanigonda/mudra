import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useState } from 'react';
import { containsRect } from '@mudra/pdf-geometry';
import { LocalPdfCanvas } from '../../../shared/pdf/LocalPdfCanvas';
import { FieldOverlay, type RecipientSlot } from '../../../shared/pdf/PdfPatterns';
import { toViewPercent } from '../../../shared/pdf/pageGeometry';
import { Button, Typography } from '../../../shared/ui';
import { geometryForPage, pageIds, type LocalDraft } from '../model/localDraft';

/** Read-only projection of the same inspected pages and native field rectangles. */
export function LocalReviewPreview({
  draft,
  documentForFile,
}: {
  draft: LocalDraft;
  documentForFile: (id: string) => PDFDocumentProxy | undefined;
}) {
  const pages = pageIds(draft.files);
  const [index, setIndex] = useState(0);
  const id = pages[Math.min(index, Math.max(0, pages.length - 1))];
  const geometry = id ? geometryForPage(draft.files, id) : undefined;
  if (!id || !geometry) return <p>No inspected PDF page available.</p>;
  const separator = id.lastIndexOf(':');
  const fileId = id.slice(0, separator);
  const document = documentForFile(fileId);
  const file = draft.files.find((item) => item.id === fileId);
  const signers = draft.recipients.filter((item) => item.role === 'signer');
  const overlays = draft.fields
    .filter((field) => field.pageId === id)
    .flatMap((field) => {
      try {
        if (!containsRect(geometry.bounds, field)) return [];
        const position = toViewPercent(field, geometry);
        const slot = signers.findIndex((item) => item.id === field.recipientId) + 1;
        const signer = signers[slot - 1];
        return [
          <div
            key={field.id}
            className="mudra-local-review-overlay"
            data-review-field={field.id}
            style={{
              left: position.x + '%',
              top: position.y + '%',
              width: position.width + '%',
              height: position.height + '%',
            }}
          >
            <FieldOverlay
              type={field.type}
              {...(signer
                ? { recipient: { slot: slot as RecipientSlot, label: signer.name } }
                : {})}
              required={field.required}
              locked
            />
          </div>,
        ];
      } catch {
        // Invalid geometry is reported by the existing review checks, not projected onto a page.
        return [];
      }
    });
  return (
    <>
      <div className="mudra-local-review-stage" aria-label="Read-only PDF review">
        <Typography as="p" role="metadata">
          {file?.name} · Page {index + 1}
        </Typography>
        {document ? (
          <LocalPdfCanvas
            key={id}
            document={document}
            pageNumber={Number(id.slice(separator + 1))}
            geometry={geometry}
            zoom={100}
            overlay={overlays}
          />
        ) : (
          <div
            className="mudra-local-paper"
            style={{ width: '100%', aspectRatio: geometry.width / geometry.height }}
          >
            <strong>Synthetic sample PDF</strong>
            {overlays}
          </div>
        )}
      </div>
      <div className="mudra-local-tools" role="group" aria-label="Review page navigation">
        <Button
          label="Previous review page"
          variant="icon"
          icon="chevronLeft"
          disabled={index <= 0}
          onClick={() => setIndex((old) => Math.max(0, old - 1))}
        />
        <span>
          Page {index + 1} / {pages.length}
        </span>
        <Button
          label="Next review page"
          variant="icon"
          icon="chevron"
          disabled={index >= pages.length - 1}
          onClick={() => setIndex((old) => Math.min(pages.length - 1, old + 1))}
        />
      </div>
    </>
  );
}
