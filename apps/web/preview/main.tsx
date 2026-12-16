import { Select } from 'antd';
import { StrictMode, type ReactNode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ThemeScope } from '../src/shared/theme/ThemeScope';
import SignIn from '../src/features/auth/pages/SignIn.stories';
import Register from '../src/features/auth/pages/Register.stories';
import Recovery from '../src/features/auth/pages/Recovery.stories';
import Dashboard from '../src/features/documents/components/DashboardContent.stories';
import Documents from '../src/features/documents/components/DocumentsContent.stories';
import Details from '../src/features/documents/components/DocumentDetailsContent.stories';
import Preparation from '../src/features/preparation/components/LocalPreparationFlow.stories';
import Upload from '../src/features/preparation/components/RealLocalUpload.stories';
import Access from '../src/features/recipient/components/RecipientAccess.stories';
import Submission from '../src/features/recipient/components/RecipientSubmission.stories';
import Viewer from '../src/features/recipient/components/RecipientViewer.stories';
import Appearance from '../src/features/appearance/AppearanceContent.stories';
import Studio from '../src/features/appearance/ThemeStudioScreen.stories';
import States from '../src/shared/ui/specimens/SharedStates.stories';
import { DeveloperShowcase } from '../src/app/showcase/DeveloperShowcase';
import '../src/shared/styles/fonts';
import '../src/shared/styles/global.scss';
import '../src/shared/ui/core.scss';
import './preview.scss';

type Entry = { id: string; label: string; render: () => ReactNode };

// Reuse existing synthetic React compositions, not the Storybook runtime.
const entries: readonly Entry[] = [
  { id: 'showcase', label: 'UI-024 · Components and showcase', render: () => <DeveloperShowcase /> },
  { id: 'sign-in', label: 'UI-001 · Sign in', render: () => <SignIn.component /> },
  { id: 'register', label: 'UI-002 · Register', render: () => <Register.component /> },
  { id: 'verify', label: 'UI-003 · Verify email', render: () => <Recovery.component screen="verify" /> },
  { id: 'forgot', label: 'UI-004 · Forgot password', render: () => <Recovery.component screen="forgot" /> },
  { id: 'reset', label: 'UI-005 · Reset password', render: () => <Recovery.component screen="reset" /> },
  { id: 'dashboard', label: 'UI-006 · Dashboard', render: () => <Dashboard.component {...Dashboard.args} /> },
  { id: 'documents', label: 'UI-007 · Documents', render: () => <Documents.component {...Documents.args} /> },
  { id: 'details', label: 'UI-008 · Document details', render: () => <Details.component {...Details.args} /> },
  { id: 'upload', label: 'UI-010 · Local PDF upload', render: () => <Upload.component {...Upload.args} /> },
  { id: 'preparation', label: 'UI-010–015 / 017–020 · Preparation and self-sign journey', render: () => <Preparation.component {...Preparation.args} /> },
  { id: 'invitation', label: 'UI-016 · Recipient invitation', render: () => <Access.component {...Access.args} invitation /> },
  { id: 'submission', label: 'UI-020 · Submission status', render: () => <Submission.component {...Submission.args} /> },
  { id: 'viewer', label: 'UI-021 · PDF viewer', render: () => <Viewer.component scenario="agreement" /> },
  { id: 'appearance', label: 'UI-022 · Appearance', render: () => <Appearance.component {...Appearance.args} /> },
  { id: 'studio', label: 'UI-023 · Theme Studio journey', render: () => <Studio.component {...Studio.args} /> },
  { id: 'unavailable', label: 'UI-025 · Access unavailable', render: () => <Access.component {...Access.args} scenario="unavailable" /> },
  { id: 'states', label: 'UI-026 · Shared states', render: () => <States.component {...States.args} /> },
];

function Preview() {
  const [selected, setSelected] = useState(
    () => new URLSearchParams(window.location.search).get('screen') ?? 'showcase',
  );
  const entry = entries.find((item) => item.id === selected) ?? entries[0]!;
  function select(id: string) {
    const url = new URL(window.location.href);
    url.searchParams.set('screen', id);
    window.history.replaceState(null, '', url);
    setSelected(id);
  }
  return (
    <ThemeScope mode="public">
      <header className="mudra-review-toolbar">
        <strong>Mudra · Local FE review</strong>
        <Select
          aria-label="Preview screen"
          value={entry.id}
          options={entries.map(({ id, label }) => ({ value: id, label }))}
          onChange={select}
          className="mudra-review-select"
        />
        <p>Development-only UI specimens. Synthetic data; no real account or document mutations. Profile (UI-009) requires the real identity session.</p>
      </header>
      <BrowserRouter>
        <div key={entry.id}>{entry.render()}</div>
      </BrowserRouter>
    </ThemeScope>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing local preview root');
if (import.meta.env.DEV) {
  createRoot(root).render(
    <StrictMode>
      <Preview />
    </StrictMode>,
  );
}
