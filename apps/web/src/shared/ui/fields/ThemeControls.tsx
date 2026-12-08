import { Field, type FieldProps } from './Field';
import { TextInput } from './TextInput';

type SliderProps = FieldProps & {
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onValueChange: (value: number) => void;
};

/** Integer steps match the approved font-size and radius controls. */
export function Slider({
  label,
  id,
  hint,
  error,
  required,
  disabled,
  size,
  value,
  min,
  max,
  step,
  unit = '',
  onValueChange,
}: SliderProps) {
  if (
    ![value, min, max, step].every(Number.isSafeInteger) ||
    step <= 0 ||
    min >= max ||
    value < min ||
    value > max ||
    (value - min) % step !== 0 ||
    (max - min) % step !== 0
  ) {
    throw new Error('Slider requires a bounded integer step and value');
  }
  return (
    <Field {...{ label, id, hint, error, required, disabled, size }}>
      {(attributes) => (
        <div className="mudra-range-row">
          <input
            {...attributes}
            type="range"
            className="mudra-range"
            min={min}
            max={max}
            step={step}
            value={value}
            aria-valuetext={unit ? value + ' ' + unit : String(value)}
            onChange={(event) => onValueChange(event.currentTarget.valueAsNumber)}
          />
          <output htmlFor={attributes.id} aria-live="off">
            {value}
            {unit ? ' ' + unit : ''}
          </output>
        </div>
      )}
    </Field>
  );
}

type ColorPickerProps = Omit<FieldProps, 'required'> & {
  hexId?: string;
  /** Last valid parsed color; independent of the raw editable draft. */
  color: string;
  hexDraft: string;
  onHexChange: (value: string) => void;
};

export function isOpaqueHex(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

/** Caller validates the draft and updates the last valid color independently. */
export function ColorPicker({
  label,
  id,
  hexId,
  hint,
  error,
  disabled,
  size,
  color,
  hexDraft,
  onHexChange,
}: ColorPickerProps) {
  if (!isOpaqueHex(color)) throw new Error('Color picker requires a last valid opaque hex color');
  return (
    <div className="mudra-color-pair">
      <Field {...{ label, id, hint, disabled, size }}>
        {(attributes) => (
          <input
            {...attributes}
            className="mudra-field-control mudra-color-picker"
            type="color"
            value={color.toLowerCase()}
            onChange={(event) => onHexChange(event.currentTarget.value)}
          />
        )}
      </Field>
      <TextInput
        {...(hexId ? { id: hexId } : {})}
        label={label + ' hex'}
        kind="hex"
        value={hexDraft}
        onValueChange={onHexChange}
        error={error}
        disabled={disabled}
        size={size}
        hint="Use #RRGGBB."
      />
    </div>
  );
}
