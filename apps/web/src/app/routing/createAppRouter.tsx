import { createBrowserRouter, type RouteObject } from 'react-router-dom';
import { AppRoutes } from './AppRoutes';
import { IdentityAcceptanceRoutes } from './IdentityAcceptanceRoutes';

/** Builds the shared route tree without loaders so data routers and memory tests stay aligned. */
export function buildAppRoutes(identityRoutes: boolean): RouteObject[] {
  return [
    {
      path: '*',
      element: identityRoutes ? <IdentityAcceptanceRoutes /> : <AppRoutes />,
    },
  ];
}

export function createAppRouter(identityRoutes: boolean) {
  return createBrowserRouter(buildAppRoutes(identityRoutes));
}
