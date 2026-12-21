import { lstatSync, mkdirSync, opendirSync, realpathSync, rmdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

const markerName = '.expensive-operation-held';

// Controlled single-host candidate: API and worker must use the same private,
// dedicated local scratch volume. Never mount this directory in the parser.
export async function createExpensiveOperationAdmission(scratchRoot: string) {
  if (!isAbsolute(scratchRoot)) throw new Error('Invalid private resource root');
  const root = realpathSync(scratchRoot);
  const initial = lstatSync(root);
  if (!initial.isDirectory() || (initial.mode & 0o077) !== 0) {
    throw new Error('Invalid private resource root');
  }
  // Bounded local metadata operations keep the HTTP release callback synchronous.
  const marker = join(root, markerName);
  const sameRoot = () => {
    // The upload service still uses the configured path, which may be an alias.
    if (realpathSync(scratchRoot) !== root) return false;
    const current = lstatSync(root);
    return (
      current.isDirectory() &&
      current.dev === initial.dev &&
      current.ino === initial.ino &&
      (current.mode & 0o077) === 0
    );
  };
  const scratchIsEmpty = () => {
    const directory = opendirSync(root);
    try {
      for (let entry = directory.readSync(); entry; entry = directory.readSync()) {
        if (entry.name !== markerName) return false;
      }
      return true;
    } finally {
      directory.closeSync();
    }
  };

  return async function acquire(signal: AbortSignal): Promise<(() => boolean) | null> {
    if (signal.aborted) return null;
    try {
      if (!sameRoot() || signal.aborted) return null;
      // Atomic mkdir is shared by processes, without a DB connection or queue.
      mkdirSync(marker, { mode: 0o700 });
      const held = lstatSync(marker);
      let released = false;
      const release = () => {
        if (released) return false;
        released = true;
        try {
          if (!sameRoot() || !scratchIsEmpty()) return false;
          const current = lstatSync(marker);
          if (!current.isDirectory() || current.dev !== held.dev || current.ino !== held.ino) {
            return false;
          }
          rmdirSync(marker);
          return true;
        } catch {
          return false;
        }
      };
      // Unknown scratch or a crashed owner blocks new work. No expiry, automatic
      // stealing or abort-triggered release while isolated processing may run.
      if (!scratchIsEmpty()) return null;
      if (signal.aborted) {
        release();
        return null;
      }
      return release;
    } catch {
      return null;
    }
  };
}
