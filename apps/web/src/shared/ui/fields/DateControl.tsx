import { Button } from '../Button';
import { Field, type FieldProps } from './Field';
import { formatDateOnly, isDateOnly } from './dateOnly';

type Props = FieldProps & {
  name?: string;
  value: string;
  min?: string;
  max?: string;
  readOnly?: boolean;
  onValueChange: (value: string) => void;
};

/** Native calendar/editing UI; browser locale controls the editable segments. */
export function DateControl({
  label,
  id,
  hint,
  error,
  required,
  disabled,
  size,
  name,
  value,
  min,
  max,
  readOnly = false,
  onValueChange,
}: Props) {
  if (
    (value !== '' && !isDateOnly(value)) ||
    (min !== undefined && !isDateOnly(min)) ||
    (max !== undefined && !isDateOnly(max)) ||
    (min !== undefined && max !== undefined && min > max)
  ) {
    throw new Error('Invalid date-only value or bounds');
  }
  const display = value === '' ? 'Date format: DD/MM/YYYY.' : 'Date: ' + formatDateOnly(value);
  return (
    <Field
      {...{ label, id, error, required, disabled, size }}
      hint={[hint, display].filter(Boolean).join(' ')}
    >
      {(attributes) => (
        <div className="mudra-field-control-row">
          <input
            {...attributes}
            className="mudra-field-control"
            type="date"
            name={name}
            value={value}
            min={min}
            max={max}
            readOnly={readOnly}
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (next === '' || isDateOnly(next)) onValueChange(next);
            }}
          />
          {!required && !readOnly && (
            <Button
              variant="secondary"
              label={`Clear ${label.toLowerCase()}`}
              aria-controls={attributes.id}
              disabled={disabled || value === ''}
              onClick={() => onValueChange('')}
            />
          )}
        </div>
      )}
    </Field>
  );
}
