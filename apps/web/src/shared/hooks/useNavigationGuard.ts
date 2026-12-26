import { useCallback, useEffect, useRef } from 'react';
import { useBlocker, type BlockerFunction } from 'react-router-dom';

export interface NavigationGuardOptions {
  /** True when leaving risks unconfirmed work, active operations or unresolved conflicts. */
  when: boolean;
  /** Optional bypass (for example when session expiry requires leaving immediately). */
  disabled?: boolean;
}

export interface NavigationGuard {
  /** True when an in-app or browser Back/Forward transition is currently paused. */
  isBlocked: boolean;
  /** Lets the paused transition continue after explicit user confirmation. */
  proceed: () => void;
  /** Cancels the paused transition and preserves the current route and work. */
  reset: () => void;
  /** Runs an explicit exit callback while bypassing the blocker for that single transition. */
  bypassAndRun: (action: () => void) => void;
}

/** Shared navigation guard combining React Router useBlocker with beforeunload protection. */
export function useNavigationGuard({
  when,
  disabled = false,
}: NavigationGuardOptions): NavigationGuard {
  const active = when && !disabled;
  const bypassRef = useRef(false);

  const shouldBlock = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation }) => {
      if (bypassRef.current) {
        bypassRef.current = false;
        return false;
      }
      if (!active) return false;
      // Ignore no-op navigations that stay on the exact same route target.
      return (
        currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search ||
        currentLocation.hash !== nextLocation.hash
      );
    },
    [active],
  );

  const blocker = useBlocker(shouldBlock);

  useEffect(() => {
    if (!active && blocker.state === 'blocked') {
      blocker.reset();
    }
  }, [active, blocker]);

  useEffect(() => {
    if (!active) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [active]);

  const proceed = useCallback(() => {
    if (blocker.state === 'blocked') blocker.proceed();
  }, [blocker]);

  const reset = useCallback(() => {
    if (blocker.state === 'blocked') blocker.reset();
  }, [blocker]);

  const bypassAndRun = useCallback((action: () => void) => {
    bypassRef.current = true;
    try {
      action();
    } finally {
      bypassRef.current = false;
    }
  }, []);

  return {
    isBlocked: blocker.state === 'blocked',
    proceed,
    reset,
    bypassAndRun,
  };
}
