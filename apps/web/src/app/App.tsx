import { AppProviders } from './providers/AppProviders';
import { AppRoutes } from './routing/AppRoutes';
import { IdentityAcceptanceRoutes } from './routing/IdentityAcceptanceRoutes';

import { isIdentityRouteMode } from './routing/identityMode';
import type { IdentityLink } from './routing/identityLink';

export function App({ identityLink = null }: { identityLink?: IdentityLink | null }) {
  return (
    <AppProviders>
      {isIdentityRouteMode(import.meta.env.MODE) ? (
        <IdentityAcceptanceRoutes identityLink={identityLink} />
      ) : (
        <AppRoutes />
      )}
    </AppProviders>
  );
}
