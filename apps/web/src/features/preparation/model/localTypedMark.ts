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

export type LocalDrawnMark = Readonly<{
  method: 'draw';
  kind: MarkKind;
  ink: MarkInk;
  image: string;
}>;
export type LocalUploadedMark = Readonly<{
  method: 'upload';
  kind: MarkKind;
  mime: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
  image: string;
}>;
export type LocalMark = LocalTypedMark | LocalDrawnMark | LocalUploadedMark;

// Bounded browser-created PNG only; not independent image validation or an API contract.
export function readLocalMark(value: string, kind: MarkKind): LocalMark | null {
  const typed = readTypedMark(value, kind);
  if (typed) return typed;
  try {
    const mark = JSON.parse(value) as Partial<LocalDrawnMark> | Partial<LocalUploadedMark> | null;
    if (mark?.method === 'upload') {
      // Shape guard for previously browser-validated session values, not untrusted server input.
      if (
        mark.kind !== kind ||
        (mark.mime !== 'image/png' && mark.mime !== 'image/jpeg') ||
        typeof mark.width !== 'number' ||
        !Number.isInteger(mark.width) ||
        typeof mark.height !== 'number' ||
        !Number.isInteger(mark.height) ||
        mark.width < 1 ||
        mark.height < 1 ||
        mark.width > 2048 ||
        mark.height > 2048 ||
        mark.width * mark.height > 4_000_000 ||
        typeof mark.image !== 'string' ||
        mark.image.length > 2_666_692 ||
        !mark.image.startsWith('data:' + mark.mime + ';base64,') ||
        !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(mark.image)
      )
        return null;
      return {
        method: 'upload',
        kind,
        mime: mark.mime,
        width: mark.width,
        height: mark.height,
        image: mark.image,
      };
    }
    if (
      !mark ||
      mark.method !== 'draw' ||
      mark.kind !== kind ||
      (mark.ink !== 'black' && mark.ink !== 'blue') ||
      typeof mark.image !== 'string' ||
      mark.image.length > 400_000 ||
      !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(mark.image)
    )
      return null;
    const header = atob(
      mark.image.slice('data:image/png;base64,'.length, 'data:image/png;base64,'.length + 32),
    );
    if (header.slice(0, 8) !== '\x89PNG\r\n\x1a\n' || header.slice(12, 16) !== 'IHDR') return null;
    const dimension = (offset: number) =>
      header.charCodeAt(offset) * 16777216 +
      header.charCodeAt(offset + 1) * 65536 +
      header.charCodeAt(offset + 2) * 256 +
      header.charCodeAt(offset + 3);
    const width = dimension(16);
    const height = dimension(20);
    if (width < 1 || width > 480 || height < 1 || height > 150) return null;
    return { method: 'draw', kind, ink: mark.ink, image: mark.image };
  } catch {
    return null;
  }
}
