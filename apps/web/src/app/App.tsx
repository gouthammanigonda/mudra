import { AppProviders } from './providers/AppProviders';
import { AppRoutes } from './routing/AppRoutes';
import { IdentityAcceptanceRoutes } from './routing/IdentityAcceptanceRoutes';

import type { IdentityLink } from './routing/identityLink';

export function App({ identityLink = null }: { identityLink?: IdentityLink | null }) {
  return (
    <AppProviders>
      {import.meta.env.MODE === 'identity-acceptance' ? (
        <IdentityAcceptanceRoutes identityLink={identityLink} />
      ) : (
        <AppRoutes />
      )}
    </AppProviders>
  );
}
