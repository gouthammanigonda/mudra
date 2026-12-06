import { QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeScope } from '../../shared/theme/ThemeScope';
import { AppErrorBoundary } from './AppErrorBoundary';
import { createScopeQueryClient } from './queryClient';

// Only the anonymous foundation is mounted. Protected scopes require separate clients.
export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createScopeQueryClient);
  return (
    <AppErrorBoundary>
      <ThemeScope mode="public">
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>{children}</BrowserRouter>
        </QueryClientProvider>
      </ThemeScope>
    </AppErrorBoundary>
  );
}
