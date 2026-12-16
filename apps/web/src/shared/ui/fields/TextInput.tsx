import { ConfigProvider, Input, Typography, type InputProps, type InputRef } from 'antd';
import enUS from 'antd/locale/en_US';
import type { ComponentPropsWithRef } from 'react';
import { Field, type FieldProps } from './Field';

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
                  ? {
                      iconRender: (visible: boolean) => (
                        <Typography.Text type="secondary">{visible ? 'Hide' : 'Show'}</Typography.Text>
                      ),
                    }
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
