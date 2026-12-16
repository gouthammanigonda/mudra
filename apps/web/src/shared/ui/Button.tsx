import type { ComponentPropsWithRef } from 'react';
import { Icon, type IconName } from './Icon';

export type ButtonSize = 'small' | 'medium' | 'large';
type TextVariant = 'primary' | 'secondary' | 'tertiary' | 'destructive';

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

/** Native semantics, approved Mudra states and no arbitrary styling overrides. */
export function Button({
  variant = 'primary',
  size = 'medium',
  label,
  icon,
  iconPosition = 'start',
  pendingLabel,
  disabled = false,
  type = 'button',
  ...native
}: Props) {
  if (!label.trim() || (pendingLabel !== undefined && !pendingLabel.trim())) {
    throw new Error('Button requires non-empty action and pending labels');
  }

  const pending = pendingLabel !== undefined;
  return (
    <button
      {...native}
      className={`mudra-button mudra-button--${variant} mudra-button--${size}`}
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      aria-label={pendingLabel ?? label}
      data-pending={pending || undefined}
    >
      <span className="mudra-button-content" aria-hidden={true}>
        {icon && (iconPosition === 'start' || variant === 'icon') && <Icon name={icon} size={16} />}
        {variant !== 'icon' && <span>{label}</span>}
        {icon && iconPosition === 'end' && variant !== 'icon' && <Icon name={icon} size={16} />}
      </span>
      {pending && (
        <span className="mudra-button-pending" aria-hidden={true}>
          <span className="mudra-spinner" />
          <span>{pendingLabel}</span>
        </span>
      )}
    </button>
  );
}
