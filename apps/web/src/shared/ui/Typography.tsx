import { Typography as AntTypography } from 'antd';
import { createElement, type ReactNode } from 'react';

export const typographyRoles = [
  'hero',
  'page-title',
  'metric',
  'section-title',
  'card-title',
  'body',
  'long-reading',
  'label',
  'supporting',
  'metadata',
  'eyebrow',
] as const;

export type TypographyRole = (typeof typographyRoles)[number];

const titleLevels = { h1: 1, h2: 2, h3: 3, h4: 4, h5: 5 } as const;
type Element = keyof typeof titleLevels | 'h6' | 'p' | 'span' | 'div' | 'label';

type Props = {
  role: TypographyRole;
  as: Element;
  children: ReactNode;
  id?: string;
  htmlFor?: string;
};

/** Keep semantic heading levels independent of Mudra's visual roles. */
export function Typography({ role, as, children, id, htmlFor }: Props) {
  const props = {
    className: `mudra-type mudra-type--${role}`,
    ...(id === undefined ? {} : { id }),
  };

  if (as === 'h1' || as === 'h2' || as === 'h3' || as === 'h4' || as === 'h5') {
    return (
      <AntTypography.Title {...props} level={titleLevels[as]}>
        {children}
      </AntTypography.Title>
    );
  }
  if (as === 'span') {
    return <AntTypography.Text {...props}>{children}</AntTypography.Text>;
  }
  if (as === 'div') {
    return <AntTypography.Paragraph {...props}>{children}</AntTypography.Paragraph>;
  }

  // AntD Title supports h1–h5 and Paragraph renders a div, not a p or label.
  return createElement(as, { ...props, htmlFor }, children);
}
