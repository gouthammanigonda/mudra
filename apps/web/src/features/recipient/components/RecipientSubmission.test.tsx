import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { RecipientSubmission, type SubmittedDocumentState } from './RecipientSubmission';

const noop = () => undefined;
function render(state: SubmittedDocumentState, refresh: 'idle' | 'checking' | 'failed' = 'idle') {
  return renderToStaticMarkup(
    <RecipientSubmission
      state={state}
      refresh={refresh}
      onRefresh={noop}
      onReviewSubmitted={noop}
      onViewFinal={noop}
      onDownloadFinal={noop}
      onExit={noop}
      exitLabel="Exit"
    />,
  );
}
test('only confirmed completion and explicit final access expose final actions', () => {
  for (const kind of ['waiting', 'finalizing', 'unavailable'] as const) {
    const html = render({ kind, canReview: true });
    expect(html).toContain('Review my submitted fields');
    expect(html).not.toContain('Download final PDF');
    expect(html).not.toContain('View final PDF');
    expect(html).not.toContain('Retry finalization');
  }
  const denied = render({ kind: 'completed', finalAccess: 'separate-link-required' });
  expect(denied).toContain('Final access required');
  expect(denied).not.toContain('Download final PDF');
  const allowed = render({ kind: 'completed', finalAccess: 'authorized' });
  expect(allowed).toContain('Download final PDF');
  expect(allowed).not.toContain('Review my submitted fields');
});
test('refresh uncertainty removes private actions and never invents completion', () => {
  for (const refresh of ['checking', 'failed'] as const) {
    expect(render({ kind: 'completed', finalAccess: 'authorized' }, refresh)).not.toContain(
      'Download final PDF',
    );
    const html = render({ kind: 'waiting', canReview: true }, refresh);
    expect(html).not.toContain('Review my submitted fields');
    expect(html).not.toContain('Completed');
    expect(html).toContain('Refresh status');
  }
  expect(render({ kind: 'waiting', canReview: false })).not.toContain('Review my submitted fields');
});
