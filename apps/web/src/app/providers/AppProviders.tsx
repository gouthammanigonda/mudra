import { QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ThemeScope } from '../../shared/theme/ThemeScope';
import { AppErrorBoundary } from './AppErrorBoundary';
import { createScopeQueryClient } from './queryClient';

// Providers wrap the router tree; RouterProvider sits inside App so data-router hooks work everywhere.
export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createScopeQueryClient);
  return (
    <AppErrorBoundary>
      <ThemeScope mode="public">
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </ThemeScope>
    </AppErrorBoundary>
  );
}
