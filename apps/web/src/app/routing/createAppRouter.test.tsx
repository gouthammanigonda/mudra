import { QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, test } from 'vitest';
import { createScopeQueryClient } from '../providers/queryClient';
import { buildAppRoutes } from './createAppRouter';
import { IdentityLinkProvider, useIdentityLink } from './IdentityLinkContext';

function LinkProbe() {
  const link = useIdentityLink();
  return <span>{link ? `${link.path}:${link.revision}` : 'none'}</span>;
}

describe('createAppRouter shared route tree', () => {
  test('renders anonymous foundation and unavailable routes via data router', () => {
    const queryClient = createScopeQueryClient();
    const homeRouter = createMemoryRouter(buildAppRoutes(false), { initialEntries: ['/'] });
    const homeHtml = renderToStaticMarkup(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={homeRouter} />
      </QueryClientProvider>,
    );
    expect(homeHtml).toContain('Mudra');
    expect(homeHtml).toContain('Development foundation');

    const missingRouter = createMemoryRouter(buildAppRoutes(false), {
      initialEntries: ['/unknown-path'],
    });
    const missingHtml = renderToStaticMarkup(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={missingRouter} />
      </QueryClientProvider>,
    );
    expect(missingHtml).toContain('Page unavailable.');
  });

  test('builds identity route tree without loaders and shares IdentityLink context', () => {
    const routes = buildAppRoutes(true);
    expect(routes).toHaveLength(1);
    expect(routes[0]?.path).toBe('*');
    expect(routes[0]?.loader).toBeUndefined();

    const probeRouter = createMemoryRouter([{ path: '/', element: <LinkProbe /> }], {
      initialEntries: ['/'],
    });
    const html = renderToStaticMarkup(
      <IdentityLinkProvider value={{ path: '/verify-email', token: 'synthetic', revision: 2 }}>
        <RouterProvider router={probeRouter} />
      </IdentityLinkProvider>,
    );
    expect(html).toContain('/verify-email:2');
  });
});
