import { useSyncExternalStore } from 'react';

function subscribe(change: () => void) {
  window.addEventListener('resize', change);
  return () => window.removeEventListener('resize', change);
}

function getViewport() {
  if (window.matchMedia('(max-width: 767px)').matches) return 'mobile';
  if (window.matchMedia('(max-width: 1023px)').matches) return 'tablet';
  return 'desktop';
}

export function useWorkspaceViewport() {
  return useSyncExternalStore(subscribe, getViewport, () => 'desktop');
}
