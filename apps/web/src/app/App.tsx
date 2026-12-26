import { useState } from 'react';
import { RouterProvider } from 'react-router-dom';
import { AppProviders } from './providers/AppProviders';
import { createAppRouter } from './routing/createAppRouter';
import type { IdentityLink } from './routing/identityLink';
import { IdentityLinkProvider } from './routing/IdentityLinkContext';
import { isIdentityRouteMode } from './routing/identityMode';

export function App({ identityLink = null }: { identityLink?: IdentityLink | null }) {
  // Keep the router instance stable across hashchange updates so navigation state is preserved.
  const [router] = useState(() => createAppRouter(isIdentityRouteMode(import.meta.env.MODE)));
  return (
    <AppProviders>
      <IdentityLinkProvider value={identityLink}>
        <RouterProvider router={router} />
      </IdentityLinkProvider>
    </AppProviders>
  );
}
