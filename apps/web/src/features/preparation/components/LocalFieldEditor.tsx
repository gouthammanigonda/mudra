import { useState } from 'react';
import {
  FieldOverlay,
  FieldPalette,
  FieldProperties,
  PdfWorkspaceFrame,
  type FieldType,
  type RecipientSlot,
} from '../../../shared/pdf/PdfPatterns';
import { Button, Select, Typography } from '../../../shared/ui';
import { boundField, pageIds, type LocalDraft, type LocalField } from '../model/localDraft';
import './local-preparation.scss';

export function LocalFieldEditor({
  draft,
  onFields,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: {
  draft: LocalDraft;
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
  const [clipboard, setClipboard] = useState<LocalField | null>(null);
  const active = draft.fields.find((field) => field.id === selected);

  function update(patch: Partial<LocalField>) {
    if (!active) return;
    onFields(
      draft.fields.map((field) =>
        field.id === active.id ? boundField({ ...field, ...patch }) : field,
      ),
    );
  }

  function add(field?: LocalField) {
    if (!pages.includes(page) || !signers.some((row) => row.id === recipient)) return;
    const next: LocalField = field
      ? { ...field, id: crypto.randomUUID(), x: field.x + 3, y: field.y + 3 }
      : {
          id: crypto.randomUUID(),
          pageId: page,
          recipientId: recipient,
          type,
          label: type,
          required: true,
          x: 10,
          y: 15,
          width: 40,
          height: 12,
          radioGroup: '',
          placeholder: '',
        };
    onFields([...draft.fields, boundField(next)]);
    setSelected(next.id);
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
      <p>Local sample pages. Position controls use preview coordinates, not PDF geometry.</p>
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
            {pages.map((id, index) => (
              <div
                key={id}
                className="mudra-local-paper"
                style={{ width: Math.min(100, zoom) + '%' }}
                aria-label={'Sample page ' + (index + 1)}
              >
                <strong>Sample page {index + 1}</strong>
                <p>Synthetic agreement</p>
                {draft.fields
                  .filter((field) => field.pageId === id)
                  .map((field) => {
                    const slot = signers.findIndex((row) => row.id === field.recipientId) + 1;
                    const signer = signers[slot - 1];
                    return (
                      <div
                        key={field.id}
                        className="mudra-local-field"
                        style={{
                          left: field.x + '%',
                          top: field.y + '%',
                          width: field.width + '%',
                          height: field.height + '%',
                        }}
                      >
                        <FieldOverlay
                          type={field.type}
                          {...(signer
                            ? {
                                recipient: { slot: slot as RecipientSlot, label: signer.name },
                              }
                            : {})}
                          required={field.required}
                          selected={field.id === selected}
                          onSelect={() => setSelected(field.id)}
                        />
                      </div>
                    );
                  })}
              </div>
            ))}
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
                onValueChange={(pageId) => update({ pageId })}
              />
              <div className="mudra-local-tools" role="group" aria-label="Position and size">
                <Button
                  label="Move left"
                  variant="secondary"
                  onClick={() => update({ x: active.x - 2 })}
                />
                <Button
                  label="Move right"
                  variant="secondary"
                  onClick={() => update({ x: active.x + 2 })}
                />
                <Button
                  label="Move up"
                  variant="secondary"
                  onClick={() => update({ y: active.y - 2 })}
                />
                <Button
                  label="Move down"
                  variant="secondary"
                  onClick={() => update({ y: active.y + 2 })}
                />
                <Button
                  label="Wider"
                  variant="secondary"
                  onClick={() => update({ width: active.width + 2 })}
                />
                <Button
                  label="Narrower"
                  variant="secondary"
                  onClick={() => update({ width: active.width - 2 })}
                />
                <Button
                  label="Taller"
                  variant="secondary"
                  onClick={() => update({ height: active.height + 2 })}
                />
                <Button
                  label="Shorter"
                  variant="secondary"
                  onClick={() => update({ height: active.height - 2 })}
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
