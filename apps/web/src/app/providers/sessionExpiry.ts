const maxTimerDelay = 2_147_483_647;

export function isSessionExpired(expiresAt: string, now = Date.now()): boolean {
  const deadline = Date.parse(expiresAt);
  return !Number.isFinite(deadline) || deadline <= now;
}

// Long deadlines may exceed the browser timer limit; recheck the clock before firing.
export function scheduleSessionExpiry(expiresAt: string, onExpire: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  let cancelled = false;

  function check() {
    if (cancelled) return;
    if (isSessionExpired(expiresAt)) {
      onExpire();
      return;
    }
    const remaining = Date.parse(expiresAt) - Date.now();
    timer = setTimeout(check, Math.min(remaining, maxTimerDelay));
  }

  timer = setTimeout(check, 0);
  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}
