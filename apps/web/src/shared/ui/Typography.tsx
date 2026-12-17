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

// Size aliases reuse approved visual roles, including responsive and theme scaling.
export const typographySizes = {
  xs: 'metadata',
  s: 'supporting',
  m: 'body',
  l: 'card-title',
  xl: 'section-title',
  '2xl': 'page-title',
  '3xl': 'hero',
  '4xl': 'metric',
} as const satisfies Record<string, TypographyRole>;

export type TypographySize = keyof typeof typographySizes;

export const typographyRoleSizes = {
  hero: '3xl',
  'page-title': '2xl',
  metric: '4xl',
  'section-title': 'xl',
  'card-title': 'l',
  body: 'm',
  'long-reading': 'l',
  label: 'm',
  supporting: 's',
  metadata: 'xs',
  eyebrow: 'xs',
} as const satisfies Record<TypographyRole, TypographySize>;

const titleLevels = { h1: 1, h2: 2, h3: 3, h4: 4, h5: 5 } as const;
type Element = keyof typeof titleLevels | 'h6' | 'p' | 'span' | 'div' | 'label';

type Props = {
  as: Element;
  children: ReactNode;
  id?: string;
  htmlFor?: string;
} & ({ role: TypographyRole; size?: TypographySize } | { role?: never; size: TypographySize });

/** Keep semantic heading levels independent of Mudra's visual roles. */
export function Typography({ role, size, as, children, id, htmlFor }: Props) {
  if (role && size && typographyRoleSizes[role] !== size) {
    throw new Error('Typography size must match its approved visual role');
  }
  const resolvedRole = role ?? (size === undefined ? 'body' : typographySizes[size]);
  const props = {
    className: `mudra-type mudra-type--${resolvedRole}`,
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

export const typographySpecimens: readonly { role: TypographyRole; text: string }[] = [
  { role: 'hero', text: 'Make your mark.' },
  { role: 'page-title', text: 'Documents' },
  { role: 'metric', text: '24' },
  { role: 'section-title', text: 'Recent documents' },
  { role: 'card-title', text: 'Service agreement' },
  { role: 'body', text: 'Manage documents and signatures.' },
  { role: 'long-reading', text: 'Sample document content for component review.' },
  { role: 'label', text: 'Document title' },
  { role: 'supporting', text: 'Choose a document to continue.' },
  { role: 'metadata', text: 'Updated today · 2 recipients' },
  { role: 'eyebrow', text: 'DOCUMENT WORKSPACE' },
];
export const typographyExamples = typographySpecimens.map(({ role, text }) => {
  const size = typographyRoleSizes[role];
  const props: Props =
    typographySizes[size] === role
      ? { as: 'p', size, children: text }
      : { as: 'p', size, role, children: text };
  return { id: role, label: size + ' · ' + role, props };
});
