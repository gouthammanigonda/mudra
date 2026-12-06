import { QueryClient } from '@tanstack/react-query';

/** A new client for each application access scope; never a global persisted cache. */
export function createScopeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}
