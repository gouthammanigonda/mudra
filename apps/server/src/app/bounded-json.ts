import type { Request } from 'express';

type BodyResult = { kind: 'valid'; value: unknown } | { kind: 'invalid' | 'oversized' };

export function readBoundedJson(
  req: Request,
  maxBytes: number,
  bodyBudgetMs: number,
): Promise<BodyResult> {
  return new Promise((resolve) => {
    const bytes = Buffer.alloc(maxBytes);
    let used = 0;
    let settled = false;
    const timer = setTimeout(() => finish({ kind: 'invalid' }), bodyBudgetMs);
    function finish(result: BodyResult) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      req.pause();
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('aborted', onFailure);
      req.off('error', onFailure);
      resolve(result);
    }
    function onFailure() {
      finish({ kind: 'invalid' });
    }
    function onData(chunk: Buffer) {
      if (used + chunk.byteLength > maxBytes) return finish({ kind: 'oversized' });
      chunk.copy(bytes, used);
      used += chunk.byteLength;
    }
    function onEnd() {
      if (
        req.headers['content-length'] !== undefined &&
        Number(req.headers['content-length']) !== used
      )
        return finish({ kind: 'invalid' });
      try {
        const value: unknown = JSON.parse(
          new TextDecoder('utf8', { fatal: true }).decode(bytes.subarray(0, used)),
        );
        finish({ kind: 'valid', value });
      } catch {
        finish({ kind: 'invalid' });
      }
    }
    if (req.aborted || req.destroyed) return onFailure();
    if (req.readableEnded) return onEnd();
    req.once('aborted', onFailure);
    req.once('error', onFailure);
    req.once('end', onEnd);
    req.on('data', onData);
  });
}
