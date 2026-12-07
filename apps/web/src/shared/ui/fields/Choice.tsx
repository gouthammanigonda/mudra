import { useId, type ReactNode } from 'react';
import { Button } from '../Button';

type ChoiceProps = {
  label: string;
  id?: string;
  name?: string;
  hint?: string;
  disabled?: boolean;
};

type CheckboxProps = ChoiceProps & {
  checked: boolean;
  indeterminate?: boolean;
  onCheckedChange: (checked: boolean) => void;
  required?: boolean;
};

type SwitchProps = ChoiceProps & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

function ChoiceLabel({
  label,
  id,
  hint,
  children,
}: {
  label: string;
  id: string;
  hint: string | undefined;
  children: ReactNode;
}) {
  if (!label.trim()) throw new Error('Choice requires a visible label');
  return (
    <div className="mudra-choice-field">
      <label className="mudra-choice" htmlFor={id}>
        {children}
        <span>{label}</span>
      </label>
      {hint && (
        <p className="mudra-field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}

/** Mixed state is for aggregate selection, not a third submitted value. */
export function Checkbox({
  label,
  id,
  name,
  hint,
  disabled,
  checked,
  indeterminate = false,
  required,
  onCheckedChange,
}: CheckboxProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  return (
    <ChoiceLabel label={label} id={fieldId} hint={hint}>
      <input
        ref={(node) => {
          if (node) node.indeterminate = indeterminate;
        }}
        id={fieldId}
        name={name}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        required={required}
        aria-checked={indeterminate ? 'mixed' : undefined}
        aria-describedby={hint ? `${fieldId}-hint` : undefined}
        onChange={(event) => onCheckedChange(event.currentTarget.checked)}
      />
    </ChoiceLabel>
  );
}

/** A boolean setting; the parent owns any explicit Apply/Save action. */
export function Switch({ label, id, name, hint, disabled, checked, onCheckedChange }: SwitchProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  return (
    <ChoiceLabel label={label} id={fieldId} hint={hint}>
      <input
        id={fieldId}
        name={name}
        type="checkbox"
        role="switch"
        className="mudra-switch"
        checked={checked}
        disabled={disabled}
        aria-describedby={hint ? `${fieldId}-hint` : undefined}
        onChange={(event) => onCheckedChange(event.currentTarget.checked)}
      />
    </ChoiceLabel>
  );
}

type RadioOption = { value: string; label: string; disabled?: boolean };

type RadioProps = {
  label: string;
  name?: string;
  options: readonly RadioOption[];
  value: string;
  onValueChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  hint?: string;
  error?: string;
  allowClear?: boolean;
};

export function RadioGroup({
  label,
  name,
  options,
  value,
  onValueChange,
  required = false,
  disabled = false,
  hint,
  error,
  allowClear = false,
}: RadioProps) {
  const id = useId();
  const groupName = name ?? id;
  const values = new Set(options.map((option) => option.value));
  if (!label.trim() || values.size !== options.length || values.has('')) {
    throw new Error('Radio group requires a label and unique non-empty option values');
  }
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-error` : '']
    .filter(Boolean)
    .join(' ');
  return (
    <fieldset
      className="mudra-radio-group"
      disabled={disabled}
      aria-describedby={describedBy || undefined}
      aria-invalid={error ? true : undefined}
    >
      <legend className="mudra-field-label">
        {label}
        {required && <span> (required)</span>}
      </legend>
      {options.map((option, index) => {
        const optionId = `${id}-${index}`;
        return (
          <label key={option.value} className="mudra-choice" htmlFor={optionId}>
            <input
              id={optionId}
              type="radio"
              name={groupName}
              value={option.value}
              checked={value === option.value}
              required={required}
              disabled={option.disabled}
              onChange={() => onValueChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        );
      })}
      {hint && (
        <p className="mudra-field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="mudra-field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
      {allowClear && !required && (
        <Button
          variant="tertiary"
          label="Clear selection"
          disabled={disabled || value === ''}
          onClick={() => onValueChange('')}
        />
      )}
    </fieldset>
  );
}
