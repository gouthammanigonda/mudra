import { Checkbox, Select } from 'antd';
import { useId, type ReactNode } from 'react';
import { Field } from '../ui/fields/Field';
import { labelSelectPopup } from '../ui/fields/labelSelectPopup';
import { Button, Icon, Notice, TextInput, Typography } from '../ui';
import './pdf-patterns.scss';

export const fieldTypes = [
  'Signature',
  'Initials',
  'Name',
  'Date',
  'Email',
  'Text',
  'Checkbox',
  'Radio',
] as const;
export type FieldType = (typeof fieldTypes)[number];

type WorkspaceProps = {
  palette: ReactNode;
  inspector: ReactNode;
  pages: ReactNode;
  paletteOpen: boolean;
  inspectorOpen: boolean;
  onPaletteToggle: () => void;
  onInspectorToggle: () => void;
  zoomLabel: string;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFit: () => void;
  history?: { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void };
  saveLabel?: string;
  fieldActions?: ReactNode;
};

/** CMP-28 layout only. Pages, scale, actions and save state are caller-owned. */
export function PdfWorkspaceFrame({
  palette,
  inspector,
  pages,
  paletteOpen,
  inspectorOpen,
  onPaletteToggle,
  onInspectorToggle,
  zoomLabel,
  onZoomOut,
  onZoomIn,
  onFit,
  history,
  saveLabel,
  fieldActions,
}: WorkspaceProps) {
  const id = useId();
  return (
    <div className="mudra-pdf-frame">
      <div className="mudra-pdf-toolbar" role="group" aria-label="PDF workspace controls">
        <Button
          label="Fields and pages"
          variant="secondary"
          aria-expanded={paletteOpen}
          aria-controls={id + '-palette'}
          onClick={onPaletteToggle}
        />
        {history && (
          <div className="mudra-pdf-tools" role="group" aria-label="History">
            <Button
              label="Undo"
              variant="secondary"
              disabled={!history.canUndo}
              onClick={history.onUndo}
            />
            <Button
              label="Redo"
              variant="secondary"
              disabled={!history.canRedo}
              onClick={history.onRedo}
            />
          </div>
        )}
        <div className="mudra-pdf-tools" role="group" aria-label="Document zoom">
          <Button label="Zoom out" variant="secondary" onClick={onZoomOut} />
          <Typography as="span" role="label">
            {zoomLabel}
          </Typography>
          <Button label="Zoom in" variant="secondary" onClick={onZoomIn} />
          <Button label="Fit page width" variant="secondary" onClick={onFit} />
        </div>
        {fieldActions && (
          <div className="mudra-pdf-tools" role="group" aria-label="Field editing">
            {fieldActions}
          </div>
        )}
        <Button
          label="Field properties"
          variant="secondary"
          aria-expanded={inspectorOpen}
          aria-controls={id + '-inspector'}
          onClick={onInspectorToggle}
        />
        {saveLabel && (
          <Typography as="span" role="metadata">
            {saveLabel}
          </Typography>
        )}
      </div>
      <div className="mudra-pdf-columns" data-palette={paletteOpen} data-inspector={inspectorOpen}>
        <section
          id={id + '-palette'}
          className="mudra-pdf-panel"
          aria-label="Field palette and pages"
          hidden={!paletteOpen}
        >
          {palette}
        </section>
        <section className="mudra-pdf-pages" aria-label="Document pages" tabIndex={0}>
          {pages}
        </section>
        <section
          id={id + '-inspector'}
          className="mudra-pdf-panel"
          aria-label="Selected field properties"
          hidden={!inspectorOpen}
        >
          {inspector}
        </section>
      </div>
    </div>
  );
}

export function FieldPalette({
  selected,
  onSelect,
  disabled = false,
}: {
  selected: FieldType | null;
  onSelect: (type: FieldType) => void;
  disabled?: boolean;
}) {
  return (
    <div className="mudra-field-palette" role="group" aria-label="Field types">
      {fieldTypes.map((type) => (
        <Button
          key={type}
          label={type}
          icon={type === 'Signature' || type === 'Initials' ? 'pen' : 'file'}
          variant="secondary"
          aria-pressed={selected === type}
          disabled={disabled}
          onClick={() => onSelect(type)}
        />
      ))}
    </div>
  );
}

export type RecipientSlot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
type OverlayProps = {
  type: FieldType;
  recipient?: { slot: RecipientSlot; label: string };
  selected?: boolean;
  required?: boolean;
  invalid?: boolean;
  locked?: boolean;
  onSelect?: () => void;
};

/** CMP-29 visual overlay. Handles are decorative until the editor feature supplies gestures. */
export function FieldOverlay({
  type,
  recipient,
  selected = false,
  required = false,
  invalid = false,
  locked = false,
  onSelect,
}: OverlayProps) {
  const label = [
    recipient ? recipient.slot + ' · ' + recipient.label : 'Unassigned',
    type,
    required ? 'Required' : 'Optional',
    invalid ? 'Invalid' : '',
    locked ? 'Locked' : '',
  ]
    .filter(Boolean)
    .join(' / ');
  const content = (
    <>
      <Icon name={type === 'Signature' || type === 'Initials' ? 'pen' : 'file'} size={16} />
      <span>{label}</span>
      {selected && !locked && (
        <span className="mudra-overlay-handles" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
    </>
  );
  const attributes = {
    className: 'mudra-field-overlay',
    'data-slot': recipient?.slot ?? 'unassigned',
    'data-selected': selected,
    'data-invalid': invalid,
  };
  return onSelect && !locked ? (
    <button {...attributes} type="button" aria-pressed={selected} onClick={onSelect}>
      {content}
    </button>
  ) : (
    <span {...attributes}>{content}</span>
  );
}

export type PropertyValues = {
  type: FieldType;
  recipientId: string;
  label: string;
  required: boolean;
  placeholder: string;
  radioGroup: string;
};

type PropertyProps = {
  value: PropertyValues;
  recipients: readonly { value: string; label: string }[];
  radioGroups: readonly { value: string; label: string }[];
  onChange: (value: PropertyValues) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  disabled?: boolean;
  overlap?: boolean;
};

/** CMP-30 controlled single-field settings; no recipient values or geometry mutation. */
export function FieldProperties({
  value,
  recipients,
  radioGroups,
  onChange,
  onDuplicate,
  onDelete,
  disabled = false,
  overlap = false,
}: PropertyProps) {
  for (const options of [recipients, radioGroups]) {
    const values = new Set(options.map((option) => option.value));
    if (values.size !== options.length || values.has('')) {
      throw new Error('Select options require unique non-empty values');
    }
  }

  return (
    <fieldset className="mudra-field-properties" disabled={disabled}>
      <legend>Field properties</legend>
      <Typography as="h3" role="card-title">
        {value.type}
      </Typography>
      <Field label="Recipient" disabled={disabled}>
        {(attributes) => (
          <Select<string>
            id={attributes.id}
            aria-label="Recipient"
            popupRender={labelSelectPopup('Recipient')}
            aria-required={attributes.required}
            aria-invalid={attributes['aria-invalid']}
            aria-describedby={attributes['aria-describedby']}
            disabled={attributes.disabled}
            className="mudra-field-control mudra-antd-field"
            virtual={false}
            options={[{ value: '', label: 'Unassigned' }, ...recipients]}
            placeholder="Unassigned"
            value={value.recipientId}
            onChange={(recipientId) => onChange({ ...value, recipientId })}
          />
        )}
      </Field>
      <TextInput
        label="Label"
        value={value.label}
        onValueChange={(label) => onChange({ ...value, label })}
        disabled={disabled}
      />
      <Checkbox
        className="mudra-choice"
        checked={value.required}
        onChange={(event) => onChange({ ...value, required: event.target.checked })}
        disabled={Boolean(disabled)}
      >
        Required
      </Checkbox>
      {value.type === 'Text' && (
        <TextInput
          label="Placeholder"
          value={value.placeholder}
          maxLength={500}
          onValueChange={(placeholder) => onChange({ ...value, placeholder })}
          disabled={disabled}
        />
      )}
      {value.type === 'Radio' && (
        <Field label="Radio group" disabled={disabled}>
          {(attributes) => (
            <Select<string>
              id={attributes.id}
              aria-label="Radio group"
              popupRender={labelSelectPopup('Radio group')}
              aria-required={attributes.required}
              aria-invalid={attributes['aria-invalid']}
              aria-describedby={attributes['aria-describedby']}
              disabled={attributes.disabled}
              className="mudra-field-control mudra-antd-field"
              virtual={false}
              value={value.radioGroup}
              options={[{ value: '', label: 'Choose a group' }, ...radioGroups]}
              placeholder="Choose a group"
              onChange={(radioGroup) => onChange({ ...value, radioGroup })}
            />
          )}
        </Field>
      )}
      {overlap && (
        <Notice
          tone="warning"
          title="Fields overlap"
          message="Overlapping values may be difficult to read. You can still send."
        />
      )}
      <div className="mudra-pdf-tools">
        <Button label="Duplicate" variant="secondary" disabled={disabled} onClick={onDuplicate} />
        <Button label="Delete" variant="destructive" disabled={disabled} onClick={onDelete} />
      </div>
    </fieldset>
  );
}
