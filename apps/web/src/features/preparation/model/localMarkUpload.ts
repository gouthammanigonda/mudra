// Browser-local preview checks only. Server admission and finalization remain independent.
// DOC-029 transport ceiling, not a fallback effective policy.
export const MARK_UPLOAD_MAX_BYTES = 2_000_000;

export function markUploadLimitLabel(maxBytes: number | null): string | null {
  if (
    maxBytes === null ||
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1 ||
    maxBytes > MARK_UPLOAD_MAX_BYTES
  )
    return null;
  return maxBytes % 1_000_000 === 0
    ? `${maxBytes / 1_000_000} MB`
    : `${maxBytes.toLocaleString('en-US')} bytes`;
}

function checkMarkUploadSize(size: number, maxBytes: number | null) {
  const label = markUploadLimitLabel(maxBytes);
  if (!label || maxBytes === null) throw new Error('Mark upload configuration unavailable.');
  if (size < 1 || size > maxBytes) throw new Error('Choose an image no larger than ' + label + '.');
}
// Temporary resource ceilings for isolated feasibility, not an approved production contract.
const MAX_EDGE = 2048;
const MAX_PIXELS = 4_000_000;

export type MarkImageHeader = Readonly<{
  mime: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
}>;

function boundedHeader(
  mime: MarkImageHeader['mime'],
  width: number,
  height: number,
): MarkImageHeader {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_EDGE ||
    height > MAX_EDGE ||
    width * height > MAX_PIXELS
  ) {
    throw new Error('Image dimensions exceed the local preview limit.');
  }
  return { mime, width, height };
}

/** Inspect actual bytes and dimensions before invoking the browser image decoder. */
export function inspectMarkImage(bytes: Uint8Array, maxBytes: number | null): MarkImageHeader {
  checkMarkUploadSize(bytes.length, maxBytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const png = [137, 80, 78, 71, 13, 10, 26, 10];
  if (png.every((value, index) => bytes[index] === value)) {
    if (bytes.length < 33 || view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452) {
      throw new Error('Invalid PNG image header.');
    }
    return boundedHeader('image/png', view.getUint32(16), view.getUint32(20));
  }
  if (bytes[0] === 255 && bytes[1] === 216) {
    let offset = 2;
    while (offset < bytes.length) {
      if (bytes[offset++] !== 255) break;
      while (bytes[offset] === 255) offset++;
      const marker = bytes[offset++];
      if (marker === undefined || marker === 0 || marker === 0xd9 || marker === 0xda) break;
      if (marker === 1 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > bytes.length) break;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > bytes.length) break;
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        if (length < 8) break;
        return boundedHeader('image/jpeg', view.getUint16(offset + 5), view.getUint16(offset + 3));
      }
      offset += length;
    }
    throw new Error('Invalid JPEG image header.');
  }
  throw new Error('Choose a PNG or JPEG image.');
}

/** Test visible variation on a white PDF page without altering the source image. */
export function hasVisibleMark(pixels: Uint8ClampedArray): boolean {
  if (pixels.length < 8 || pixels.length % 4 !== 0) return false;
  const firstAlpha = pixels[3]! / 255;
  const firstR = Math.round(255 * (1 - firstAlpha) + pixels[0]! * firstAlpha);
  const firstG = Math.round(255 * (1 - firstAlpha) + pixels[1]! * firstAlpha);
  const firstB = Math.round(255 * (1 - firstAlpha) + pixels[2]! * firstAlpha);
  let varies = false;
  let hasInk = Math.min(firstR, firstG, firstB) < 253;
  for (let i = 4; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3]! / 255;
    const r = Math.round(255 * (1 - alpha) + pixels[i]! * alpha);
    const g = Math.round(255 * (1 - alpha) + pixels[i + 1]! * alpha);
    const b = Math.round(255 * (1 - alpha) + pixels[i + 2]! * alpha);
    if (Math.min(r, g, b) < 253) hasInk = true;
    if (Math.max(Math.abs(r - firstR), Math.abs(g - firstG), Math.abs(b - firstB)) > 2)
      varies = true;
    if (hasInk && varies) return true;
  }
  return false;
}

/** Validate real decoding and visible pixels. Never retain image bytes, pixels or a bitmap here. */
export async function validateLocalMarkUpload(
  file: File,
  maxBytes: number | null,
): Promise<MarkImageHeader> {
  checkMarkUploadSize(file.size, maxBytes);
  const header = inspectMarkImage(new Uint8Array(await file.arrayBuffer()), maxBytes);
  if (file.type && file.type !== header.mime) {
    throw new Error('Image type does not match its contents.');
  }
  const bitmap = await createImageBitmap(new Blob([file], { type: header.mime })).catch(() => {
    throw new Error('Image could not be decoded.');
  });
  const canvas = document.createElement('canvas');
  try {
    boundedHeader(header.mime, bitmap.width, bitmap.height);
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Image preview is unavailable.');
    context.drawImage(bitmap, 0, 0);
    if (!hasVisibleMark(context.getImageData(0, 0, canvas.width, canvas.height).data)) {
      throw new Error('Choose an image containing a visible mark.');
    }
    return { mime: header.mime, width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Original browser-validated image for this in-memory preview only; no persistent library. */
export async function readLocalMarkUpload(file: File, maxBytes: number | null) {
  const header = await validateLocalMarkUpload(file, maxBytes);
  const image = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Image preview is unavailable.'));
    };
    reader.onerror = () => reject(new Error('Image preview is unavailable.'));
    reader.readAsDataURL(new Blob([file], { type: header.mime }));
  });
  return { ...header, image };
}
