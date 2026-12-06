import { Route, Routes } from 'react-router-dom';
import { foundationTitle } from '../foundation';

function FoundationPage() {
  return (
    <main className="foundation-page">
      <h1>{foundationTitle}</h1>
      <p>Development foundation — product screens are not implemented yet.</p>
    </main>
  );
}

function UnavailablePage() {
  return (
    <main className="foundation-page">
      <h1>Page unavailable.</h1>
      <a href="/">Return to Mudra</a>
    </main>
  );
}

// Only foundation routes. Approved product and protected routes are not mounted.
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<FoundationPage />} />
      <Route path="*" element={<UnavailablePage />} />
    </Routes>
  );
}
