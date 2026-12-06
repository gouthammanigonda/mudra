import { createElement, type ReactNode } from 'react';

export type TypographyRole =
  | 'hero'
  | 'page-title'
  | 'metric'
  | 'section-title'
  | 'card-title'
  | 'body'
  | 'long-reading'
  | 'label'
  | 'supporting'
  | 'metadata'
  | 'eyebrow';

type Element = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p' | 'span' | 'div' | 'label';

type Props = {
  role: TypographyRole;
  as: Element;
  children: ReactNode;
  id?: string;
  htmlFor?: string;
};

/** Visual role and semantic heading level are deliberately independent. */
export function Typography({ role, as, children, id, htmlFor }: Props) {
  return createElement(as, { className: `mudra-type mudra-type--${role}`, id, htmlFor }, children);
}
