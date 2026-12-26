import { useId, type ReactNode } from 'react';

export const fieldSizes = ['small', 'medium', 'large'] as const;
export type FieldSize = (typeof fieldSizes)[number];

export const fieldExampleStates = ['default', 'error', 'read-only', 'disabled'] as const;

export type FieldProps = {
  label: string;
  id?: string | undefined;
  hint?: string | undefined;
  error?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  size?: FieldSize | undefined;
  labelAction?: ReactNode;
};

type ControlAttributes = {
  id: string;
  required: boolean;
  disabled: boolean;
  'aria-invalid': true | undefined;
  'aria-describedby': string | undefined;
};

type Props = FieldProps & {
  children: (attributes: ControlAttributes) => ReactNode;
  counter?: string | undefined;
};

/** One visible label and stable accessible descriptions for each native field. */
export function Field({
  label,
  id,
  hint,
  error,
  required = false,
  disabled = false,
  size = 'medium',
  counter,
  labelAction,
  children,
}: Props) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  if (!label.trim() || !fieldId.trim()) throw new Error('Field requires a label and identifier');

  const describedBy = [
    hint ? `${fieldId}-hint` : null,
    error ? `${fieldId}-error` : null,
    counter !== undefined ? `${fieldId}-count` : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={`mudra-field mudra-field--${size}`}>
      <div className="mudra-field-label-row">
        <label className="mudra-field-label" htmlFor={fieldId}>
          {label}
          {required && <span aria-hidden="true"> (required)</span>}
        </label>
        {labelAction}
      </div>
      {children({
        id: fieldId,
        required,
        disabled,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy || undefined,
      })}
      {hint && (
        <p id={`${fieldId}-hint`} className="mudra-field-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${fieldId}-error`} className="mudra-field-error">
          {error}
        </p>
      )}
      {counter !== undefined && (
        <p id={`${fieldId}-count`} className="mudra-field-count">
          {counter}
        </p>
      )}
    </div>
  );
}
