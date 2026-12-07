import type { ComponentPropsWithRef } from 'react';
import { Field, type FieldProps } from './Field';

type Props = FieldProps &
  Pick<
    ComponentPropsWithRef<'textarea'>,
    'ref' | 'name' | 'placeholder' | 'maxLength' | 'rows' | 'autoComplete' | 'onBlur' | 'onFocus'
  > & {
    value: string;
    onValueChange: (value: string) => void;
    readOnly?: boolean;
  };

/** Count uses the native maxLength unit (UTF-16 code units); no silent truncation. */
export function Textarea({
  label,
  id,
  hint,
  error,
  required,
  disabled,
  size,
  value,
  onValueChange,
  readOnly = false,
  maxLength,
  rows = 3,
  ...native
}: Props) {
  const fieldProps = { label, id, hint, error, required, disabled, size };
  const counter = maxLength === undefined ? undefined : `${value.length} / ${maxLength}`;
  return (
    <Field {...fieldProps} counter={counter}>
      {(attributes) => (
        <textarea
          {...native}
          {...attributes}
          className="mudra-field-control mudra-textarea"
          value={value}
          readOnly={readOnly}
          rows={rows}
          maxLength={maxLength}
          onChange={(event) => onValueChange(event.currentTarget.value)}
        />
      )}
    </Field>
  );
}
