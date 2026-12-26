import { Checkbox, Select } from 'antd';
import { useRef, useState, type KeyboardEvent } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { Rect } from '@mudra/pdf-geometry';
import { LocalPdfCanvas } from '../../../shared/pdf/LocalPdfCanvas';
import { fromViewPercent, toViewPercent } from '../../../shared/pdf/pageGeometry';
import {
  FieldOverlay,
  FieldProperties,
  PdfWorkspaceFrame,
  type FieldType,
  type RecipientSlot,
} from '../../../shared/pdf/PdfPatterns';
import { Field } from '../../../shared/ui/fields/Field';
import { labelSelectPopup } from '../../../shared/ui/fields/labelSelectPopup';
import { Button, Typography } from '../../../shared/ui';
import { geometryForPage, pageIds, type LocalDraft, type LocalField } from '../model/localDraft';
import { duplicateFieldBatch, moveFieldBatch } from '../model/fieldBatch';
import { FieldGesture, type GesturePlacement } from './FieldGesture';
import { PlacementPalette } from './PlacementPalette';
import './local-preparation.scss';

export function LocalFieldEditor({
  draft,
  documentForFile,
  onFields,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onReview,
}: {
  draft: LocalDraft;
  documentForFile: (id: string) => PDFDocumentProxy | undefined;
  onFields: (fields: LocalField[]) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onReview: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const pages = pageIds(draft.files);
  const signers = draft.recipients.filter((row) => row.role === 'signer');
  const [page, setPage] = useState(pages[0] ?? '');
  const [recipient, setRecipient] = useState(signers[0]?.id ?? '');
  const [type, setType] = useState<FieldType>('Signature');
  const [selection, setSelection] = useState<string[]>([]);
  const [zoom, setZoom] = useState(100);
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [pagesOpen, setPagesOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [geometryError, setGeometryError] = useState('');
  const [clipboard, setClipboard] = useState<LocalField[]>([]);
  const chosen = draft.fields.filter((field) => selection.includes(field.id));
  const active = chosen.length === 1 ? chosen[0] : undefined;
  function selectOne(id: string) {
    setSelection([id]);
  }
  function toggle(id: string) {
    setSelection((old) => (old.includes(id) ? old.filter((item) => item !== id) : [...old, id]));
  }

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
    if (!chosen.length) return;
    const moved = moveFieldBatch(chosen, draft.files, { dx, dy, dw, dh });
    if (!moved) {
      setGeometryError('All selected fields must remain inside their pages.');
      return;
    }
    const changes = new Map(moved.map((field) => [field.id, field]));
    onFields(draft.fields.map((field) => changes.get(field.id) ?? field));
    setGeometryError('');
  }

  function copy() {
    if (chosen.length) setClipboard(chosen.map((field) => ({ ...field })));
  }

  function duplicate(fields: LocalField[], targetPage?: string) {
    if (
      !fields.length ||
      fields.some((field) => !signers.some((row) => row.id === field.recipientId))
    )
      return;
    const copies = duplicateFieldBatch(fields, draft.files, () => crypto.randomUUID(), targetPage);
    if (!copies) {
      setGeometryError('All copied fields must fit inside their pages.');
      return;
    }
    onFields([...draft.fields, ...copies]);
    setSelection(copies.map((field) => field.id));
    setGeometryError('');
  }

  function jumpToPage(id: string) {
    setPage(id);
    const scroller = root.current?.querySelector<HTMLElement>('.mudra-pdf-pages');
    const target = Array.from(
      scroller?.querySelectorAll<HTMLElement>('[data-preparation-page]') ?? [],
    ).find((item) => item.dataset.preparationPage === id);
    if (!scroller || !target) return;
    const bounds = (target.closest('.mudra-local-page-sheet') ?? target).getBoundingClientRect();
    const visible = scroller.getBoundingClientRect();
    scroller.scrollTop += bounds.top - visible.top;
  }

  function fitPageWidth() {
    const scroller = root.current?.querySelector<HTMLElement>('.mudra-pdf-pages');
    if (!scroller) return;
    const style = getComputedStyle(scroller);
    const available =
      scroller.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const widest = Math.max(
      1,
      ...pages.map((id) => Math.min(640, geometryForPage(draft.files, id)?.width ?? 0)),
    );
    // Common display scale for every page; native geometry and edit history are untouched.
    setZoom(Math.max(50, Math.min(150, Math.floor((available / widest) * 100))));
  }

  function add(
    fieldType = type,
    targetId = page,
    view: Rect = { x: 10, y: 15, width: 40, height: 12 },
  ) {
    const geometry = geometryForPage(draft.files, targetId);
    if (!geometry || !signers.some((row) => row.id === recipient)) return;
    const native = fromViewPercent(view, geometry);
    if (!native) {
      setGeometryError('The field must fit inside the page.');
      return;
    }
    const next: LocalField = {
      pageId: targetId,
      recipientId: recipient,
      type: fieldType,
      label: fieldType,
      required: true,
      radioGroup: '',
      placeholder: '',
      ...native,
      id: crypto.randomUUID(),
    };
    onFields([...draft.fields, next]);
    setType(fieldType);
    setPage(targetId);
    selectOne(next.id);
    setGeometryError('');
  }

  function commitGesture(placements: GesturePlacement[]) {
    const changes = new Map<string, LocalField>();
    for (const placement of placements) {
      const field = draft.fields.find((row) => row.id === placement.id);
      const geometry = geometryForPage(draft.files, placement.pageId);
      const rectangle = geometry ? fromViewPercent(placement.view, geometry) : null;
      if (!field || !rectangle) {
        setGeometryError('The field must remain inside the page.');
        return;
      }
      changes.set(field.id, { ...field, ...rectangle, pageId: placement.pageId });
    }
    if (!changes.size) return;
    const next = draft.fields.map((field) => changes.get(field.id) ?? field);
    if (
      next.every((field, index) => {
        const old = draft.fields[index];
        return (
          old &&
          field.pageId === old.pageId &&
          field.x === old.x &&
          field.y === old.y &&
          field.width === old.width &&
          field.height === old.height
        );
      })
    )
      return;
    onFields(next);
    setSelection([...changes.keys()]);
    setGeometryError('');
  }

  function remove() {
    if (!chosen.length) return;
    onFields(draft.fields.filter((field) => !selection.includes(field.id)));
    setSelection([]);
    setGeometryError('');
  }

  function shortcuts(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target;
    if (
      !(target instanceof HTMLElement) ||
      target.closest('input, textarea, select, [contenteditable], [role="textbox"]')
    )
      return;
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.altKey) return;
    if (
      event.currentTarget.dataset.paletteDragging ||
      event.currentTarget.querySelector('[data-gesturing]')
    )
      return;
    const command = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (command) {
      if (key === 'a') {
        event.preventDefault();
        setSelection(draft.fields.map((field) => field.id));
      } else if (key === 'c' && chosen.length) {
        event.preventDefault();
        copy();
      } else if (key === 'v' && clipboard.length) {
        event.preventDefault();
        duplicate(clipboard);
      } else if (key === 'd' && chosen.length) {
        event.preventDefault();
        duplicate(chosen);
      } else if (key === 'z') {
        event.preventDefault();
        if (event.shiftKey ? canRedo : canUndo) (event.shiftKey ? onRedo : onUndo)();
      } else if (key === 'y') {
        event.preventDefault();
        if (canRedo) onRedo();
      }
      return;
    }
    if (key === 'escape') {
      setSelection([]);
      return;
    }
    if (!chosen.length) return;
    if (key === 'delete' || key === 'backspace') {
      event.preventDefault();
      remove();
      return;
    }
    const amount = event.shiftKey ? 5 : 1;
    if (key === 'arrowleft' || key === 'arrowright' || key === 'arrowup' || key === 'arrowdown') {
      event.preventDefault();
      if (key === 'arrowleft') shiftView(-amount);
      if (key === 'arrowright') shiftView(amount);
      if (key === 'arrowup') shiftView(0, -amount);
      if (key === 'arrowdown') shiftView(0, amount);
    }
  }

  return (
    <div
      ref={root}
      className="mudra-local-editor"
      role="region"
      aria-label="PDF field editor"
      tabIndex={0}
      onKeyDown={shortcuts}
    >
      <div className="mudra-visually-hidden">
        <Typography as="h2" role="section-title">
          Prepare your documents
        </Typography>
        <p>
          Local document preview. Field positions use native page coordinates; no signing values are
          saved.
        </p>
      </div>
      {geometryError && <p role="alert">{geometryError}</p>}
      <PdfWorkspaceFrame
        paletteOpen={paletteOpen}
        inspectorOpen={inspectorOpen}
        onPaletteToggle={() => setPaletteOpen((old) => !old)}
        onInspectorToggle={() => setInspectorOpen((old) => !old)}
        zoomLabel={zoom + '%'}
        onZoomOut={() => setZoom((old) => Math.max(50, old - 25))}
        onZoomIn={() => setZoom((old) => Math.min(150, old + 25))}
        onFit={fitPageWidth}
        history={{ canUndo, canRedo, onUndo, onRedo }}
        saveLabel="Local changes only"
        fieldActions={
          <>
            <span role="status">{chosen.length} fields selected</span>
            {!inspectorOpen && <Button label="Review configuration" onClick={onReview} />}
            <Button label="Copy" variant="secondary" disabled={!chosen.length} onClick={copy} />
            <Button
              label="Paste"
              variant="secondary"
              disabled={!clipboard.length}
              onClick={() => duplicate(clipboard)}
            />
            <Button
              label="Duplicate"
              variant="secondary"
              disabled={!chosen.length}
              onClick={() => duplicate(chosen)}
            />
            <Button label="Delete" variant="secondary" disabled={!chosen.length} onClick={remove} />
            <Button
              label="Clear selection"
              variant="tertiary"
              disabled={!chosen.length}
              onClick={() => setSelection([])}
            />
          </>
        }
        palette={
          <>
            <div className="mudra-local-tools mudra-local-palette-heading">
              <Typography as="h3" role="card-title">
                Fields
              </Typography>
              <Button
                label="Pages"
                variant="tertiary"
                aria-expanded={pagesOpen}
                onClick={() => setPagesOpen((old) => !old)}
              />
            </div>
            {pagesOpen && (
              <nav aria-label="Page navigation" className="mudra-local-page-list">
                {pages.map((id, index) => (
                  <Button
                    key={id}
                    label={'Page ' + (index + 1)}
                    variant="secondary"
                    aria-current={page === id ? 'page' : undefined}
                    onClick={() => jumpToPage(id)}
                  />
                ))}
              </nav>
            )}
            <Field label="Assign fields to">
              {(attributes) => (
                <Select<string>
                  id={attributes.id}
                  aria-label="Assign fields to"
                  popupRender={labelSelectPopup('Assign fields to')}
                  className="mudra-field-control mudra-antd-field"
                  virtual={false}
                  value={recipient}
                  onChange={setRecipient}
                  options={signers.map((row) => ({ value: row.id, label: row.name }))}
                />
              )}
            </Field>
            <Field label="Placement page">
              {(attributes) => (
                <Select<string>
                  id={attributes.id}
                  aria-label="Placement page"
                  popupRender={labelSelectPopup('Placement page')}
                  className="mudra-field-control mudra-antd-field"
                  virtual={false}
                  value={page}
                  onChange={jumpToPage}
                  options={pages.map((id, index) => ({ value: id, label: 'Page ' + (index + 1) }))}
                />
              )}
            </Field>
            <PlacementPalette
              selected={type}
              disabled={!signers.some((row) => row.id === recipient)}
              onSelect={setType}
              onPlace={(fieldType, targetId, view) => add(fieldType, targetId, view)}
              onReject={() => setGeometryError('Drop the field on a visible PDF page.')}
            />
            <Button label="Place field" onClick={() => add()} />
            {draft.fields.length > 0 && (
              <Typography as="h3" role="card-title">
                Select fields
              </Typography>
            )}
            {draft.fields.map((field, index) => (
              <Checkbox
                key={field.id}
                checked={selection.includes(field.id)}
                onChange={() => toggle(field.id)}
              >
                {'Field ' +
                  (index + 1) +
                  ' · ' +
                  field.type +
                  ' · Page ' +
                  (pages.indexOf(field.pageId) + 1)}
              </Checkbox>
            ))}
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
                      selected={selection.includes(field.id)}
                      onToggle={() => toggle(field.id)}
                      onSelect={() => selectOne(field.id)}
                      onReject={() => setGeometryError('The field must remain inside a page.')}
                      onCommit={commitGesture}
                    >
                      <FieldOverlay
                        type={field.type}
                        {...(signer
                          ? { recipient: { slot: slot as RecipientSlot, label: signer.name } }
                          : {})}
                        required={field.required}
                        selected={selection.includes(field.id)}
                        onSelect={() => selectOne(field.id)}
                      />
                    </FieldGesture>
                  );
                });
              const fileName = draft.files.find((file) => file.id === id.slice(0, separator))?.name;
              return (
                <div
                  key={id}
                  className="mudra-local-page-sheet"
                  style={{ width: (Math.min(640, geometry.width) * zoom) / 100 }}
                >
                  <p className="mudra-local-page-caption">
                    {fileName} · Page {index + 1}
                  </p>
                  {document ? (
                    <LocalPdfCanvas
                      document={document}
                      pageNumber={number}
                      zoom={zoom}
                      geometry={geometry}
                      preparationPageId={id}
                      overlay={overlays}
                    />
                  ) : (
                    <div
                      className="mudra-local-paper"
                      data-preparation-page={id}
                      style={{ width: '100%' }}
                      aria-label={'Sample page ' + (index + 1)}
                    >
                      <strong>Sample page {index + 1}</strong>
                      <p>Synthetic agreement</p>
                      {overlays}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        }
        inspector={
          <>
            <Typography as="p" role="eyebrow">
              FIELD PROPERTIES
            </Typography>
            {active ? (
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
                  onDuplicate={() => duplicate([active])}
                  onDelete={remove}
                />
                <dl className="mudra-local-dimensions">
                  <div>
                    <dt>Width (pt)</dt>
                    <dd>{Number(active.width.toFixed(2))}</dd>
                  </div>
                  <div>
                    <dt>Height (pt)</dt>
                    <dd>{Number(active.height.toFixed(2))}</dd>
                  </div>
                </dl>
                <Field label="Move to page">
                  {(attributes) => (
                    <Select<string>
                      id={attributes.id}
                      aria-label="Move to page"
                      popupRender={labelSelectPopup('Move to page')}
                      className="mudra-field-control mudra-antd-field"
                      virtual={false}
                      value={active.pageId}
                      options={pages.map((id, index) => ({
                        value: id,
                        label: 'Page ' + (index + 1),
                      }))}
                      onChange={(pageId) => updateView({}, pageId)}
                    />
                  )}
                </Field>
                <div className="mudra-local-tools" role="group" aria-label="Position and size">
                  <Button label="Move left" variant="secondary" onClick={() => shiftView(-2)} />
                  <Button label="Move right" variant="secondary" onClick={() => shiftView(2)} />
                  <Button label="Move up" variant="secondary" onClick={() => shiftView(0, -2)} />
                  <Button label="Move down" variant="secondary" onClick={() => shiftView(0, 2)} />
                  <Button label="Wider" variant="secondary" onClick={() => shiftView(0, 0, 2)} />
                  <Button
                    label="Narrower"
                    variant="secondary"
                    onClick={() => shiftView(0, 0, -2)}
                  />
                  <Button
                    label="Taller"
                    variant="secondary"
                    onClick={() => shiftView(0, 0, 0, 2)}
                  />
                  <Button
                    label="Shorter"
                    variant="secondary"
                    onClick={() => shiftView(0, 0, 0, -2)}
                  />
                </div>
              </>
            ) : chosen.length > 1 ? (
              <div className="mudra-local-tools" role="group" aria-label="Batch position and size">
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
            ) : (
              <p>Select a field to change its properties.</p>
            )}
            <p className="mudra-local-coordinate-note">
              Coordinates are independent of theme and zoom.
            </p>
            <div className="mudra-local-review-action">
              <Button label="Review configuration" onClick={onReview} />
            </div>
          </>
        }
      />
    </div>
  );
}
