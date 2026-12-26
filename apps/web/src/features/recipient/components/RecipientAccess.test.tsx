import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { RecipientAccess, type RecipientAccessState } from './RecipientAccess';

test('unresolved and denied recipient contexts do not invoke private workspace rendering', () => {
  const privateRender = vi.fn(() => <p>Private fixture title</p>);
  const states: RecipientAccessState[] = [
    { kind: 'resolving' },
    { kind: 'unavailable' },
    { kind: 'retryable' },
  ];
  for (const state of states) {
    const html = renderToStaticMarkup(
      <RecipientAccess state={state} renderAuthorized={privateRender} />,
    );
    expect(html).not.toContain('Private fixture title');
    expect(html).not.toContain('Back to received documents');
    expect(html).not.toContain('Back to sign in');
  }
  expect(privateRender).not.toHaveBeenCalled();
});

test('only resolved destinations are rendered and safe return actions are explicit', () => {
  const privateRender = vi.fn((destination: string) => <p>{destination}</p>);
  const html = renderToStaticMarkup(
    <RecipientAccess
      state={{ kind: 'ready', scopeKey: 'fixture', destination: 'viewer' }}
      renderAuthorized={privateRender}
    />,
  );
  expect(privateRender).toHaveBeenCalledWith('viewer');
  expect(html).toBe('<p>viewer</p>');
  const denied = renderToStaticMarkup(
    <RecipientAccess
      state={{ kind: 'unavailable', permittedReturn: 'sign-in' }}
      renderAuthorized={privateRender}
      onSignIn={() => undefined}
      onReceived={() => undefined}
    />,
  );
  expect(denied).toContain('Back to sign in');
  expect(denied).not.toContain('Back to received documents');
});
