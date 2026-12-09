import { AppProviders } from './providers/AppProviders';
import { AppRoutes } from './routing/AppRoutes';
import { IdentityAcceptanceRoutes } from './routing/IdentityAcceptanceRoutes';

export function App() {
  return (
    <AppProviders>
      {import.meta.env.MODE === 'identity-acceptance' ? (
        <IdentityAcceptanceRoutes />
      ) : (
        <AppRoutes />
      )}
    </AppProviders>
  );
}
