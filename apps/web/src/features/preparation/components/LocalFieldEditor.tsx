import { useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { Rect } from '@mudra/pdf-geometry';
import { LocalPdfCanvas } from '../../../shared/pdf/LocalPdfCanvas';
import { fromViewPercent, toViewPercent } from '../../../shared/pdf/pageGeometry';
import {
  FieldOverlay,
  FieldPalette,
  FieldProperties,
  PdfWorkspaceFrame,
  type FieldType,
  type RecipientSlot,
} from '../../../shared/pdf/PdfPatterns';
import { Button, Select, Typography } from '../../../shared/ui';
import { geometryForPage, pageIds, type LocalDraft, type LocalField } from '../model/localDraft';
import { FieldGesture } from './FieldGesture';
import './local-preparation.scss';

export function LocalFieldEditor({
  draft,
  documentForFile,
  onFields,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: {
  draft: LocalDraft;
  documentForFile: (id: string) => PDFDocumentProxy | undefined;
  onFields: (fields: LocalField[]) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}) {
  const pages = pageIds(draft.files);
  const signers = draft.recipients.filter((row) => row.role === 'signer');
  const [page, setPage] = useState(pages[0] ?? '');
  const [recipient, setRecipient] = useState(signers[0]?.id ?? '');
  const [type, setType] = useState<FieldType>('Signature');
  const [selected, setSelected] = useState('');
  const [zoom, setZoom] = useState(100);
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [geometryError, setGeometryError] = useState('');
  const [clipboard, setClipboard] = useState<LocalField | null>(null);
  const active = draft.fields.find((field) => field.id === selected);

  function update(patch: Partial<LocalField>) {
    if (!active) return;
    onFields(
      draft.fields.map((field) => (field.id === active.id ? { ...field, ...patch } : field)),
    );
    setGeometryError('');
  }

  function updateView(patch: Partial<Rect>, targetId?: string) {
    if (!active) return;
    const source = geometryForPage(draft.files, active.pageId);
    const pageId = targetId ?? active.pageId;
    const target = geometryForPage(draft.files, pageId);
    if (!source || !target) return;
    const view = { ...toViewPercent(active, source), ...patch };
    const native = fromViewPercent(view, target);
    if (!native) {
      setGeometryError('The field must remain inside the page.');
      return;
    }
    update({ ...native, pageId });
  }

  function shiftView(dx = 0, dy = 0, dw = 0, dh = 0) {
    if (!active) return;
    const geometry = geometryForPage(draft.files, active.pageId);
    if (!geometry) return;
    const rect = toViewPercent(active, geometry);
    updateView({
      x: rect.x + dx,
      y: rect.y + dy,
      width: rect.width + dw,
      height: rect.height + dh,
    });
  }

  function add(field?: LocalField) {
    const targetId = field?.pageId ?? page;
    const geometry = geometryForPage(draft.files, targetId);
    if (!geometry || !signers.some((row) => row.id === (field?.recipientId ?? recipient))) return;
    const original = field ? toViewPercent(field, geometry) : null;
    const view = original
      ? { ...original, x: original.x + 3, y: original.y + 3 }
      : { x: 10, y: 15, width: 40, height: 12 };
    const native = fromViewPercent(view, geometry);
    if (!native) {
      setGeometryError('The field must fit inside the page.');
      return;
    }
    const next: LocalField = {
      pageId: targetId,
      recipientId: recipient,
      type,
      label: type,
      required: true,
      radioGroup: '',
      placeholder: '',
      ...field,
      ...native,
      id: crypto.randomUUID(),
    };
    onFields([...draft.fields, next]);
    setSelected(next.id);
    setGeometryError('');
  }

  function remove() {
    if (!active) return;
    onFields(draft.fields.filter((field) => field.id !== active.id));
    setSelected('');
  }

  return (
    <div className="mudra-local-editor">
      <Typography as="h2" role="section-title">
        Prepare your documents
      </Typography>
      <p>
        Local document preview. Field positions use native page coordinates; no signing values are
        saved.
      </p>
      {geometryError && <p role="alert">{geometryError}</p>}
      <div className="mudra-local-tools" role="group" aria-label="Field editing">
        <Button
          label="Copy"
          variant="secondary"
          disabled={!active}
          onClick={() => {
            if (active) setClipboard(active);
          }}
        />
        <Button
          label="Paste"
          variant="secondary"
          disabled={!clipboard}
          onClick={() => {
            if (clipboard) add(clipboard);
          }}
        />
        <Button
          label="Duplicate"
          variant="secondary"
          disabled={!active}
          onClick={() => {
            if (active) add(active);
          }}
        />
        <Button label="Delete" variant="secondary" disabled={!active} onClick={remove} />
      </div>
      <PdfWorkspaceFrame
        paletteOpen={paletteOpen}
        inspectorOpen={inspectorOpen}
        onPaletteToggle={() => setPaletteOpen((old) => !old)}
        onInspectorToggle={() => setInspectorOpen((old) => !old)}
        zoomLabel={zoom + '%'}
        onZoomOut={() => setZoom((old) => Math.max(50, old - 25))}
        onZoomIn={() => setZoom((old) => Math.min(150, old + 25))}
        onFit={() => setZoom(100)}
        history={{ canUndo, canRedo, onUndo, onRedo }}
        saveLabel="Local changes only"
        palette={
          <>
            <Select
              label="Assign fields to"
              value={recipient}
              onValueChange={setRecipient}
              options={signers.map((row) => ({ value: row.id, label: row.name }))}
            />
            <Select
              label="Placement page"
              value={page}
              onValueChange={setPage}
              options={pages.map((id, index) => ({ value: id, label: 'Page ' + (index + 1) }))}
            />
            <FieldPalette selected={type} onSelect={setType} />
            <Button label="Place field" onClick={() => add()} />
          </>
        }
        pages={
          <>
            {pages.map((id, index) => {
              const geometry = geometryForPage(draft.files, id);
              if (!geometry) return null;
              const separator = id.lastIndexOf(':');
              const document = documentForFile(id.slice(0, separator));
              const number = Number(id.slice(separator + 1));
              const overlays = draft.fields
                .filter((field) => field.pageId === id)
                .map((field) => {
                  const slot = signers.findIndex((row) => row.id === field.recipientId) + 1;
                  const signer = signers[slot - 1];
                  const view = toViewPercent(field, geometry);
                  return (
                    <FieldGesture
                      key={field.id}
                      id={field.id}
                      pageId={id}
                      native={{ x: field.x, y: field.y, width: field.width, height: field.height }}
                      view={view}
                      selected={field.id === selected}
                      onSelect={() => setSelected(field.id)}
                      onReject={() => setGeometryError('The field must remain inside a page.')}
                      onCommit={(targetId, nextView) => {
                        const target = geometryForPage(draft.files, targetId);
                        const native = target ? fromViewPercent(nextView, target) : null;
                        if (!native) {
                          setGeometryError('The field must remain inside the page.');
                          return;
                        }
                        if (
                          targetId === field.pageId &&
                          native.x === field.x &&
                          native.y === field.y &&
                          native.width === field.width &&
                          native.height === field.height
                        )
                          return;
                        onFields(
                          draft.fields.map((row) =>
                            row.id === field.id ? { ...row, ...native, pageId: targetId } : row,
                          ),
                        );
                        setSelected(field.id);
                        setGeometryError('');
                      }}
                    >
                      <FieldOverlay
                        type={field.type}
                        {...(signer
                          ? { recipient: { slot: slot as RecipientSlot, label: signer.name } }
                          : {})}
                        required={field.required}
                        selected={field.id === selected}
                        onSelect={() => setSelected(field.id)}
                      />
                    </FieldGesture>
                  );
                });
              return document ? (
                <LocalPdfCanvas
                  key={id}
                  document={document}
                  pageNumber={number}
                  zoom={zoom}
                  geometry={geometry}
                  preparationPageId={id}
                  overlay={overlays}
                />
              ) : (
                <div
                  key={id}
                  className="mudra-local-paper"
                  data-preparation-page={id}
                  style={{ width: Math.min(100, zoom) + '%' }}
                  aria-label={'Sample page ' + (index + 1)}
                >
                  <strong>Sample page {index + 1}</strong>
                  <p>Synthetic agreement</p>
                  {overlays}
                </div>
              );
            })}
          </>
        }
        inspector={
          active ? (
            <>
              <FieldProperties
                value={active}
                recipients={signers.map((row) => ({ value: row.id, label: row.name }))}
                radioGroups={[
                  { value: 'Group 1', label: 'Group 1' },
                  {
                    value: 'Group 2',
                    label: 'Group 2',
                  },
                ]}
                onChange={update}
                onDuplicate={() => add(active)}
                onDelete={remove}
              />
              <Select
                label="Move to page"
                value={active.pageId}
                options={pages.map((id, index) => ({ value: id, label: 'Page ' + (index + 1) }))}
                onValueChange={(pageId) => updateView({}, pageId)}
              />
              <div className="mudra-local-tools" role="group" aria-label="Position and size">
                <Button label="Move left" variant="secondary" onClick={() => shiftView(-2)} />
                <Button label="Move right" variant="secondary" onClick={() => shiftView(2)} />
                <Button label="Move up" variant="secondary" onClick={() => shiftView(0, -2)} />
                <Button label="Move down" variant="secondary" onClick={() => shiftView(0, 2)} />
                <Button label="Wider" variant="secondary" onClick={() => shiftView(0, 0, 2)} />
                <Button label="Narrower" variant="secondary" onClick={() => shiftView(0, 0, -2)} />
                <Button label="Taller" variant="secondary" onClick={() => shiftView(0, 0, 0, 2)} />
                <Button
                  label="Shorter"
                  variant="secondary"
                  onClick={() => shiftView(0, 0, 0, -2)}
                />
              </div>
            </>
          ) : (
            <p>Select a field to change its properties.</p>
          )
        }
      />
    </div>
  );
}
