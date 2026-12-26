import { Input } from 'antd';
import type { ComponentPropsWithRef } from 'react';
import { Field, fieldExampleStates, fieldSizes, type FieldProps } from './Field';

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
  ref,
  ...native
}: Props) {
  const fieldProps = { label, id, hint, error, required, disabled, size };
  const counter = maxLength === undefined ? undefined : `${value.length} / ${maxLength}`;
  return (
    <Field {...fieldProps} counter={counter}>
      {(attributes) => (
        <Input.TextArea
          {...native}
          {...attributes}
          className="mudra-field-control mudra-antd-field mudra-textarea"
          size={size ?? 'medium'}
          status={error ? 'error' : ''}
          ref={(instance) => {
            const element = instance?.resizableTextArea?.textArea ?? null;
            if (typeof ref === 'function') return ref(element);
            if (ref) ref.current = element;
          }}
          value={value}
          readOnly={readOnly}
          rows={rows}
          {...(maxLength === undefined ? {} : { maxLength })}
          onChange={(event) => onValueChange(event.currentTarget.value)}
        />
      )}
    </Field>
  );
}

export const textareaExamples = fieldSizes.flatMap((size) =>
  fieldExampleStates.map((state) => ({
    id: [size, state].join('-'),
    label: [size, state].join(' · '),
    props: {
      label: 'Example message',
      size,
      value: 'A synthetic document message.',
      rows: 3,
      maxLength: 120,
      ...(state === 'error' ? { error: 'Check this example message.' } : {}),
      ...(state === 'read-only' ? { readOnly: true } : {}),
      ...(state === 'disabled' ? { disabled: true } : {}),
    } satisfies Omit<Props, 'onValueChange'>,
  })),
);
