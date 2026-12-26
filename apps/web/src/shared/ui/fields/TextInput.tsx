import { ConfigProvider, Input, type InputProps, type InputRef } from 'antd';
import enUS from 'antd/locale/en_US';
import type { ComponentPropsWithRef } from 'react';
import { Field, fieldExampleStates, fieldSizes, type FieldProps } from './Field';

export const inputKinds = ['text', 'email', 'password', 'search', 'number', 'hex'] as const;
export type InputKind = (typeof inputKinds)[number];

const passwordLocale = {
  ...enUS,
  global: { ...enUS.global, show: 'Show password', hide: 'Hide password' },
};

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
    passwordRevealStyle?: 'text' | 'icon';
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
  passwordRevealStyle = 'text',
  labelAction,
  ref,
  autoComplete,
  ...native
}: Props) {
  const fieldProps = { label, id, hint, error, required, disabled, size, labelAction };

  return (
    <Field {...fieldProps}>
      {(attributes) => {
        const props: InputProps = {
          ...native,
          ...(autoComplete === undefined ? {} : { autoComplete }),
          ...attributes,
          className: 'mudra-field-control mudra-antd-field',
          size: size ?? 'medium',
          status: error ? 'error' : '',
          value,
          readOnly,
          spellCheck: kind === 'password' || kind === 'hex' ? false : undefined,
          onChange: (event) => onValueChange(event.currentTarget.value),
        };
        const bindRef = (instance: InputRef | null) => {
          const element = instance?.input ?? null;
          if (typeof ref === 'function') return ref(element);
          if (ref) ref.current = element;
        };

        if (kind === 'password') {
          return (
            <ConfigProvider locale={passwordLocale}>
              <Input.Password
                {...props}
                ref={bindRef}
                visibilityToggle={allowPasswordReveal}
                {...(passwordRevealStyle === 'text'
                  ? { iconRender: (visible: boolean) => (visible ? 'Hide' : 'Show') }
                  : {})}
              />
            </ConfigProvider>
          );
        }

        return <Input {...props} ref={bindRef} type={kind === 'hex' ? 'text' : kind} />;
      }}
    </Field>
  );
}

const inputExampleValues = {
  text: 'Example agreement',
  email: 'example@example.invalid',
  password: 'Synthetic-password',
  search: 'Agreement',
  number: '12',
  hex: '#AABBCC',
} satisfies Record<InputKind, string>;

export const textInputExamples = inputKinds.flatMap((kind) =>
  fieldSizes.flatMap((size) =>
    fieldExampleStates.map((state) => ({
      id: [kind, size, state].join('-'),
      label: [kind, size, state].join(' · '),
      props: {
        label: kind + ' example',
        kind,
        size,
        value: inputExampleValues[kind],
        ...(kind === 'password' ? { allowPasswordReveal: true } : {}),
        ...(state === 'error' ? { error: 'Check this example value.' } : {}),
        ...(state === 'read-only' ? { readOnly: true } : {}),
        ...(state === 'disabled' ? { disabled: true } : {}),
      } satisfies Omit<Props, 'onValueChange'>,
    })),
  ),
);
