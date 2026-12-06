import { AppProviders } from './providers/AppProviders';
import { AppRoutes } from './routing/AppRoutes';

export function App() {
  return (
    <AppProviders>
      <AppRoutes />
    </AppProviders>
  );
}
