import { Checkbox as AntCheckbox, Radio as AntRadio, Switch as AntSwitch } from 'antd';
import { useId } from 'react';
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

/** Mixed state is for aggregate selection, not a third submitted value. */
export function Checkbox({
  label,
  id,
  name,
  hint,
  disabled = false,
  checked,
  indeterminate = false,
  required = false,
  onCheckedChange,
}: CheckboxProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  if (!label.trim()) throw new Error('Choice requires a visible label');
  return (
    <div className="mudra-choice-field">
      <AntCheckbox
        className="mudra-choice"
        id={fieldId}
        {...(name === undefined ? {} : { name })}
        checked={checked}
        indeterminate={indeterminate}
        disabled={disabled}
        required={required}
        aria-checked={indeterminate ? 'mixed' : checked}
        {...(hint ? { 'aria-describedby': `${fieldId}-hint` } : {})}
        onChange={(event) => onCheckedChange(event.target.checked)}
      >
        {label}
      </AntCheckbox>
      {hint && (
        <p className="mudra-field-hint" id={`${fieldId}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}

/** A boolean setting; the parent owns any explicit Apply/Save action. */
export function Switch({
  label,
  id,
  name,
  hint,
  disabled = false,
  checked,
  onCheckedChange,
}: SwitchProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  if (!label.trim()) throw new Error('Choice requires a visible label');
  return (
    <div className="mudra-choice-field">
      <label className="mudra-choice" htmlFor={fieldId}>
        <AntSwitch
          id={fieldId}
          checked={checked}
          disabled={disabled}
          aria-label={label}
          aria-describedby={hint ? `${fieldId}-hint` : undefined}
          onChange={onCheckedChange}
        />
        <span>{label}</span>
      </label>
      {name && checked && !disabled && <input type="hidden" name={name} value="on" />}
      {hint && (
        <p className="mudra-field-hint" id={`${fieldId}-hint`}>
          {hint}
        </p>
      )}
    </div>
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
      <AntRadio.Group
        className="mudra-radio-options"
        name={groupName}
        value={value}
        disabled={disabled}
        onChange={(event) => onValueChange(event.target.value as string)}
      >
        {options.map((option, index) => (
          <AntRadio
            key={option.value}
            className="mudra-choice"
            id={`${id}-${index}`}
            value={option.value}
            required={required}
            disabled={disabled || Boolean(option.disabled)}
          >
            {option.label}
          </AntRadio>
        ))}
      </AntRadio.Group>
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
