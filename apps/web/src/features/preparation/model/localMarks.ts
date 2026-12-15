import type { MarkInk, MarkMode, MarkStyle } from '../../../shared/pdf/MarkCreation';
import type { LocalDraft, LocalField } from './localDraft';

export type MarkKind = 'Signature' | 'Initials';
export type LocalMark = Readonly<{
  kind: MarkKind;
  mode: MarkMode;
  image: string;
  text?: string;
  style?: MarkStyle;
  ink?: MarkInk;
}>;
export type LocalMarks = Record<string, LocalMark>;

export function isMarkKind(type: LocalField['type']): type is MarkKind {
  return type === 'Signature' || type === 'Initials';
}

export function emptyMatchingFields(
  draft: LocalDraft,
  recipientId: string,
  kind: MarkKind,
  marks: LocalMarks,
) {
  return draft.fields.filter(
    (field) => field.recipientId === recipientId && field.type === kind && !marks[field.id],
  );
}

/** Local immutable applied values. The dialog draft never changes an applied mark. */
export function applyLocalMark(
  draft: LocalDraft,
  recipientId: string,
  marks: LocalMarks,
  fieldId: string,
  mark: LocalMark,
  bulk: boolean,
): LocalMarks {
  const field = draft.fields.find(
    (row) => row.id === fieldId && row.recipientId === recipientId && row.type === mark.kind,
  );
  if (!field || !mark.image.startsWith('data:image/png;base64,')) return marks;
  const targets = bulk ? emptyMatchingFields(draft, recipientId, mark.kind, marks) : [field];
  return { ...marks, ...Object.fromEntries(targets.map((target) => [target.id, mark])) };
}

/** Provisional client memory guard; backend safe decoding and exact image bounds remain gated. */
const maxSide = 4096;
const maxPixels = 4_000_000;

export function inspectMarkImage(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0,
    height = 0,
    mime = '';
  const png = [137, 80, 78, 71, 13, 10, 26, 10];
  if (
    bytes.length >= 33 &&
    png.every((value, index) => bytes[index] === value) &&
    view.getUint32(8) === 13 &&
    String.fromCharCode(...bytes.subarray(12, 16)) === 'IHDR'
  ) {
    width = view.getUint32(16);
    height = view.getUint32(20);
    mime = 'image/png';
  } else if (bytes[0] === 255 && bytes[1] === 216) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset++] !== 255) break;
      while (bytes[offset] === 255) offset++;
      const marker = bytes[offset++];
      if (marker === undefined || marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > bytes.length) break;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > bytes.length) break;
      if ([0xc0, 0xc1, 0xc2].includes(marker) && length >= 8) {
        height = view.getUint16(offset + 3);
        width = view.getUint16(offset + 5);
        mime = 'image/jpeg';
        break;
      }
      offset += length;
    }
  }
  if (
    !mime ||
    width < 1 ||
    height < 1 ||
    width > maxSide ||
    height > maxSide ||
    width * height > maxPixels
  )
    throw new Error('Unsupported or oversized mark image.');
  return { mime, width, height };
}

export function nonblankPixels(data: Uint8ClampedArray) {
  if (data.length < 8) return false;
  // Compare visible colors over the white document surface, ignoring invisible RGB.
  const channel = (i: number, c: number) =>
    Math.round(255 + (((data[i + c] ?? 255) - 255) * (data[i + 3] ?? 0)) / 255);
  const base = [channel(0, 0), channel(0, 1), channel(0, 2)];
  for (let i = 4; i < data.length; i += 4)
    if (base.some((value, c) => Math.abs(channel(i, c) - value) > 12)) return true;
  return false;
}

export async function decodeMarkImage(file: File, maxBytes: number) {
  if (file.size < 1 || file.size > maxBytes)
    throw new Error('Mark image exceeds the configured byte limit or is empty.');
  const metadata = inspectMarkImage(new Uint8Array(await file.arrayBuffer()));
  if (file.type !== metadata.mime) throw new Error('Choose a valid PNG or JPEG image.');
  const bitmap = await createImageBitmap(file);
  try {
    if (
      bitmap.width < 1 ||
      bitmap.height < 1 ||
      bitmap.width > maxSide ||
      bitmap.height > maxSide ||
      bitmap.width * bitmap.height > maxPixels
    )
      throw new Error('Mark image dimensions exceed preview bounds.');
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image decoding unavailable.');
    context.drawImage(bitmap, 0, 0);
    if (!nonblankPixels(context.getImageData(0, 0, canvas.width, canvas.height).data))
      throw new Error('The mark image is blank.');
    return canvas.toDataURL('image/png');
  } finally {
    bitmap.close();
  }
}

export const inkColor = (ink: MarkInk) => (ink === 'blue' ? '#174A99' : '#202020');

export async function typedMarkImage(text: string, style: MarkStyle, ink: MarkInk) {
  if (!text.trim() || Array.from(text).length > 120 || /[\r\n]/.test(text)) return '';
  const font = '48px "' + style + '"';
  const loaded = await document.fonts.load(font, text);
  if (!loaded.length) throw new Error('Signature font unavailable.');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Mark preview unavailable.');
  context.font = font;
  const metric = context.measureText(text);
  const left = Math.max(0, metric.actualBoundingBoxLeft);
  const right = Math.max(metric.width, metric.actualBoundingBoxRight);
  const ascent = Math.max(1, metric.actualBoundingBoxAscent);
  const descent = Math.max(1, metric.actualBoundingBoxDescent);
  canvas.width = Math.ceil(left + right + 12);
  canvas.height = Math.ceil(ascent + descent + 12);
  if (canvas.width > maxSide || canvas.height > maxSide || canvas.width * canvas.height > maxPixels)
    throw new Error('Mark is too large for this preview.');
  context.font = font;
  context.fillStyle = inkColor(ink);
  context.fillText(text, left + 6, ascent + 6);
  if (!nonblankPixels(context.getImageData(0, 0, canvas.width, canvas.height).data)) return '';
  return canvas.toDataURL('image/png');
}
