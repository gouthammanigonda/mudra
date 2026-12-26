import { Button as AntButton } from 'antd';
import type { ComponentPropsWithRef } from 'react';
import { Icon, type IconName } from './Icon';

export const buttonVariants = {
  primary: { color: 'primary', variant: 'solid' },
  secondary: { color: 'default', variant: 'outlined' },
  tertiary: { color: 'default', variant: 'text' },
  destructive: { color: 'danger', variant: 'outlined' },
  icon: { color: 'default', variant: 'outlined' },
} as const;

export const buttonSizes = ['small', 'medium', 'large'] as const;
export type ButtonSize = (typeof buttonSizes)[number];
type TextVariant = Exclude<keyof typeof buttonVariants, 'icon'>;

type NativeProps = Omit<
  ComponentPropsWithRef<'button'>,
  | 'children'
  | 'className'
  | 'style'
  | 'dangerouslySetInnerHTML'
  | 'aria-label'
  | 'aria-busy'
  | 'aria-disabled'
>;

type Props = NativeProps & {
  label: string;
  size?: ButtonSize;
  pendingLabel?: string;
  iconPosition?: 'start' | 'end';
} & ({ variant?: TextVariant; icon?: IconName } | { variant: 'icon'; icon: IconName });

/** Preserve the feature contract; AntD owns the control and loading states. */
export function Button({
  variant = 'primary',
  size = 'medium',
  label,
  icon,
  iconPosition = 'start',
  pendingLabel,
  disabled = false,
  type = 'button',
  iconPosition = 'start',
  ref,
  ...native
}: Props) {
  if (!label.trim() || (pendingLabel !== undefined && !pendingLabel.trim())) {
    throw new Error('Button requires non-empty action and pending labels');
  }

  const pending = pendingLabel !== undefined;
  const visibleLabel = pendingLabel ?? label;
  const content = variant === 'icon' && !pending ? undefined : visibleLabel;
  return (
    <AntButton
      {...native}
      {...buttonVariants[variant]}
      className={`mudra-button mudra-button--${variant} mudra-button--${size}`}
      htmlType={type}
      size={size}
      disabled={disabled || pending}
      loading={pending}
      icon={icon ? <Icon name={icon} size={16} /> : undefined}
      iconPlacement={iconPosition}
      aria-busy={pending || undefined}
      aria-label={pendingLabel ?? label}
      ref={(instance) => {
        // Consumers still receive the native button for focus management.
        let element: unknown = instance;
        if (instance && 'nativeElement' in instance) {
          element = instance.nativeElement;
        }
        const node = element instanceof HTMLButtonElement ? element : null;
        if (typeof ref === 'function') return ref(node);
        if (ref) ref.current = node;
      }}
    >
      {content}
    </AntButton>
  );
}

export const buttonStates = ['default', 'disabled', 'pending'] as const;

/** Synthetic, source-owned examples; the catalog supplies the copy action. */
export const buttonExamples = (
  Object.keys(buttonVariants) as (keyof typeof buttonVariants)[]
).flatMap((variant) =>
  buttonSizes.flatMap((size) =>
    buttonStates.flatMap((state) =>
      (variant === 'icon' ? (['more'] as const) : ([undefined, 'plus'] as const)).map((icon) => {
        const props: Props = {
          label: variant === 'icon' ? 'More actions' : 'Example action',
          size,
          ...(variant === 'icon'
            ? { variant, icon: 'more' }
            : { variant, ...(icon ? { icon } : {}) }),
          ...(state === 'disabled' ? { disabled: true } : {}),
          ...(state === 'pending' ? { pendingLabel: 'Working…' } : {}),
        };
        return {
          id: [variant, size, state, icon ?? 'plain'].join('-'),
          label: [variant, size, state, ...(icon ? [icon] : [])].join(' · '),
          props,
          copyOnActivate: state === 'default',
        };
      }),
    ),
  ),
);
