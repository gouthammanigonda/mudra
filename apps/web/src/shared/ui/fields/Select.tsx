import type { ComponentPropsWithRef } from 'react';
import { Field, type FieldProps } from './Field';

export type SelectOption = { value: string; label: string; disabled?: boolean };

type Props = FieldProps &
  Pick<ComponentPropsWithRef<'select'>, 'name' | 'ref' | 'onBlur' | 'onFocus'> & {
    options: readonly SelectOption[];
    value: string;
    onValueChange: (value: string) => void;
    placeholder?: string;
  };

/** Native single select for small option sets, with platform keyboard and mobile behavior. */
export function Select({
  label,
  id,
  hint,
  error,
  required,
  disabled,
  size,
  options,
  value,
  onValueChange,
  placeholder,
  ...native
}: Props) {
  const values = new Set(options.map((option) => option.value));
  if (values.size !== options.length || values.has('')) {
    throw new Error('Select options require unique non-empty values');
  }
  return (
    <Field {...{ label, id, hint, error, required, disabled, size }}>
      {(attributes) => (
        <select
          {...native}
          {...attributes}
          className="mudra-field-control mudra-select"
          value={value}
          onChange={(event) => onValueChange(event.currentTarget.value)}
        >
          <option value="" disabled={required || placeholder === undefined}>
            {placeholder ?? 'Choose an option'}
          </option>
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
