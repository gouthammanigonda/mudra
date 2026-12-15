import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { captureIdentityLink } from './app/routing/identityLink';
import { App } from './app/App';
import { isIdentityRouteMode } from './app/routing/identityMode';
import './shared/styles/fonts';
import './shared/styles/global.scss';
import './shared/ui/core.scss';

const container = document.getElementById('root');
if (!container) throw new Error('Missing application root');
const root = createRoot(container);
const identityRoutes = isIdentityRouteMode(import.meta.env.MODE);
let revision = 0;

function render() {
  const identityLink = identityRoutes
    ? captureIdentityLink(window.location, window.history, revision++)
    : null;
  root.render(
    <StrictMode>
      <App identityLink={identityLink} />
    </StrictMode>,
  );
}

// Scrub credential fragments before the router starts. A second email link can open
// on the same page and produce a hash change without reloading the script.
render();
if (identityRoutes) {
  window.addEventListener('hashchange', () => {
    if (window.location.hash) render();
  });
}
