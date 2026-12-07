import { useState, type ComponentPropsWithRef } from 'react';
import { Button } from '../Button';
import { Field, type FieldProps } from './Field';

export type InputKind = 'text' | 'email' | 'password' | 'search' | 'number' | 'hex';

type NativeProps = Pick<
  ComponentPropsWithRef<'input'>,
  | 'ref'
  | 'name'
  | 'placeholder'
  | 'autoComplete'
  | 'inputMode'
  | 'maxLength'
  | 'minLength'
  | 'min'
  | 'max'
  | 'step'
  | 'onBlur'
  | 'onFocus'
>;

type Props = FieldProps &
  NativeProps & {
    kind?: InputKind;
    value: string;
    onValueChange: (value: string) => void;
    readOnly?: boolean;
    allowPasswordReveal?: boolean;
  };

/** Raw editable values stay with the caller; no silent trim, clamp or coercion. */
export function TextInput({
  label,
  id,
  hint,
  error,
  required,
  disabled,
  size,
  kind = 'text',
  value,
  onValueChange,
  readOnly = false,
  allowPasswordReveal = false,
  ...native
}: Props) {
  const [revealed, setRevealed] = useState(false);
  const canReveal = kind === 'password' && allowPasswordReveal && !disabled;
  const visible = canReveal && revealed;
  const type = kind === 'hex' || visible ? 'text' : kind;
  const fieldProps = { label, id, hint, error, required, disabled, size };
  return (
    <Field {...fieldProps}>
      {(attributes) => (
        <div className="mudra-field-control-row">
          <input
            {...native}
            {...attributes}
            className="mudra-field-control"
            type={type}
            value={value}
            readOnly={readOnly}
            spellCheck={kind === 'password' || kind === 'hex' ? false : undefined}
            onChange={(event) => onValueChange(event.currentTarget.value)}
          />
          {canReveal && (
            <Button
              variant="secondary"
              label={visible ? 'Hide password' : 'Show password'}
              aria-controls={attributes.id}
              onClick={() => setRevealed((current) => !current)}
            />
          )}
        </div>
      )}
    </Field>
  );
}
