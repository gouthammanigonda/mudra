export type ParsedByteRange =
  | Readonly<{ kind: 'full' }>
  | Readonly<{ kind: 'partial'; start: number; end: number; length: number }>
  | Readonly<{ kind: 'unsatisfiable' }>;

const rangePattern = /^bytes=(\d*)-(\d*)$/;

// Strict RFC 9110 single byte-range parser. Rejects multi-range lists, non-byte units,
// malformed syntax, zero-length suffixes and out-of-bounds ranges.
export function parseByteRangeHeader(
  header: string | undefined,
  totalBytes: number,
): ParsedByteRange {
  if (!Number.isSafeInteger(totalBytes) || totalBytes < 1) {
    return { kind: 'unsatisfiable' };
  }
  if (header === undefined) return { kind: 'full' };

  const trimmed = header.trim();
  const match = rangePattern.exec(trimmed);
  if (!match) return { kind: 'unsatisfiable' };

  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return { kind: 'unsatisfiable' };

  let start: number;
  let end: number;
  if (!rawStart) {
    const suffix = Number(rawEnd);
    if (!Number.isSafeInteger(suffix) || suffix < 1) return { kind: 'unsatisfiable' };
    start = Math.max(0, totalBytes - suffix);
    end = totalBytes - 1;
  } else {
    start = Number(rawStart);
    if (!Number.isSafeInteger(start) || start < 0 || start >= totalBytes) {
      return { kind: 'unsatisfiable' };
    }
    if (!rawEnd) {
      end = totalBytes - 1;
    } else {
      end = Number(rawEnd);
      if (!Number.isSafeInteger(end) || end < start) return { kind: 'unsatisfiable' };
      end = Math.min(end, totalBytes - 1);
    }
  }

  return { kind: 'partial', start, end, length: end - start + 1 };
}
