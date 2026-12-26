import { Fragment, type ReactNode } from 'react';
import { Button, LoadingState, Notice, StatusIndicator, Typography } from '../../../shared/ui';
import './recipient-access.scss';

export type RecipientDestination = 'signing' | 'viewer' | 'submitted' | 'final';
export type RecipientAccessState =
  | { kind: 'resolving' }
  | { kind: 'unavailable'; permittedReturn?: 'sign-in' | 'received' }
  | { kind: 'retryable' }
  | { kind: 'ready'; scopeKey: string; destination: RecipientDestination };

type Props = {
  state: RecipientAccessState;
  renderAuthorized: (destination: RecipientDestination) => ReactNode;
  onRetry?: () => void;
  onSignIn?: () => void;
  onReceived?: () => void;
};

/** UI-016/025 presentation boundary only. A future server-backed caller owns authorization,
 * access revalidation, cancellation and sensitive cache disposal. Never resolve access from UI state. */
export function RecipientAccess({ state, renderAuthorized, onRetry, onSignIn, onReceived }: Props) {
  if (state.kind === 'ready') {
    // Unmount private workspace on any unresolved/denied state or scope change.
    return <Fragment key={state.scopeKey}>{renderAuthorized(state.destination)}</Fragment>;
  }
  const resolving = state.kind === 'resolving';
  const retryable = state.kind === 'retryable';
  return (
    <div className="mudra-recipient-access">
      <header className="mudra-recipient-head">
        <div className="mudra-recipient-brand">
          <span className="mudra-recipient-wordmark">
            mudra<span>.</span>
          </span>
          <span>Document access</span>
        </div>
        <StatusIndicator
          label={
            resolving
              ? 'Checking access'
              : retryable
                ? 'Access check unavailable'
                : 'Link unavailable'
          }
          tone={resolving ? 'info' : 'warning'}
        />
      </header>
      <main className="mudra-recipient-main">
        <section
          className={
            resolving ? 'mudra-recipient-card' : 'mudra-recipient-card mudra-recipient-card--access'
          }
          aria-label="Document access"
        >
          {resolving ? (
            <>
              <Typography as="h1" role="page-title">
                Checking document access
              </Typography>
              <LoadingState label="Resolving your access…" />
            </>
          ) : (
            <>
              <div className="mudra-recipient-stamp" aria-hidden="true">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="5" y="10" width="14" height="11" rx="2" />
                  <path d="M8 10V7a4 4 0 0 1 8 0v3 M12 14v3" />
                </svg>
              </div>
              <Typography as="p" role="eyebrow">
                ACCESS UNAVAILABLE
              </Typography>
              <Typography as="h1" role="page-title">
                {retryable ? 'Unable to check access' : 'This document is unavailable.'}
              </Typography>
              <Typography as="p" role="supporting">
                {retryable
                  ? 'Try again to check whether you have access.'
                  : 'If you believe you should have access, contact the sender.'}
              </Typography>
              <Notice
                tone="info"
                title="Your document is protected"
                message="No document details are available until access is confirmed."
              />
              <div className="mudra-recipient-actions">
                {retryable && onRetry && (
                  <Button label="Try again" variant="secondary" onClick={onRetry} />
                )}
                {state.kind === 'unavailable' &&
                  state.permittedReturn === 'sign-in' &&
                  onSignIn && (
                    <Button label="Back to sign in" variant="secondary" onClick={onSignIn} />
                  )}
                {state.kind === 'unavailable' &&
                  state.permittedReturn === 'received' &&
                  onReceived && (
                    <Button
                      label="Back to received documents"
                      variant="secondary"
                      onClick={onReceived}
                    />
                  )}
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
