import { markStyles, type MarkInk, type MarkStyle } from '../../../shared/pdf/MarkCreation';

export type MarkKind = 'signature' | 'initials';
export type LocalTypedMark = Readonly<{
  method: 'type';
  kind: MarkKind;
  text: string;
  style: MarkStyle;
  ink: MarkInk;
}>;

/** Session-only preview representation, not an API or persisted mark contract. */
export function readTypedMark(value: string, kind: MarkKind): LocalTypedMark | null {
  try {
    const mark = JSON.parse(value) as Partial<LocalTypedMark> | null;
    if (
      !mark ||
      mark.method !== 'type' ||
      mark.kind !== kind ||
      typeof mark.text !== 'string' ||
      !mark.text.trim() ||
      !markStyles.includes(mark.style as MarkStyle) ||
      (mark.ink !== 'black' && mark.ink !== 'blue')
    ) {
      return null;
    }
    return {
      method: 'type',
      kind,
      text: mark.text,
      style: mark.style as MarkStyle,
      ink: mark.ink,
    };
  } catch {
    return null;
  }
}
