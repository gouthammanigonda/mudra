import type { ComponentPropsWithRef } from 'react';
import { Icon } from './Icon';

type Props = Pick<
  ComponentPropsWithRef<'a'>,
  'ref' | 'id' | 'aria-current' | 'aria-describedby' | 'target'
> & {
  href: string;
  label: string;
  background: 'canvas' | 'surface';
  external?: boolean;
  disabled?: boolean;
};

/** Disabled links have no destination, click handler or tab stop. */
export function Link({
  href,
  label,
  background,
  external = false,
  disabled = false,
  target,
  ref,
  ...attributes
}: Props) {
  if (!label.trim()) throw new Error('Link label cannot be empty');
  const className = `mudra-link mudra-link--${background}`;
  const content = (
    <>
      {label}
      {external && <Icon name="external" size={16} />}
    </>
  );

  if (disabled) {
    return (
      <span {...attributes} className={className} role="link" aria-disabled="true">
        {content}
      </span>
    );
  }

  return (
    <a
      {...attributes}
      ref={ref}
      className={className}
      href={href}
      target={target}
      rel={target === '_blank' ? 'noopener noreferrer' : undefined}
    >
      {content}
    </a>
  );
}

export const linkExamples = (['canvas', 'surface'] as const).flatMap((background) =>
  [false, true].flatMap((external) =>
    [false, true].map((disabled) => ({
      id: [background, external ? 'external' : 'internal', disabled ? 'disabled' : 'default'].join(
        '-',
      ),
      label: [
        background,
        external ? 'external' : 'internal',
        disabled ? 'disabled' : 'default',
      ].join(' · '),
      props: {
        label: 'View details',
        href: '#catalog-link-target',
        background,
        ...(external ? { external: true } : {}),
        ...(disabled ? { disabled: true } : {}),
      } satisfies Props,
    })),
  ),
);
