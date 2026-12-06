import { resolveTheme } from '@mudra/design-tokens';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { getThemeVariables } from '../../shared/styles/themeVariables';
import { AppErrorBoundary } from './AppErrorBoundary';
import { createScopeQueryClient } from './queryClient';

// Only the anonymous foundation is mounted. Protected scopes require separate clients.
const publicVariables = getThemeVariables(resolveTheme('Light')) as CSSProperties;

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createScopeQueryClient);
  return (
    <div className="mudra-scope" data-theme="Light" style={publicVariables}>
      <AppErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>{children}</BrowserRouter>
        </QueryClientProvider>
      </AppErrorBoundary>
    </div>
  );
}
