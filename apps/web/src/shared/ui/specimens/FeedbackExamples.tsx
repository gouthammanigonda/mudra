import { useState } from 'react';
import {
  Button,
  ContentState,
  LoadingState,
  Notice,
  Toast,
  Typography,
  type ToastMessage,
} from '../index';

export function FeedbackExamples({
  variant = 'all',
}: {
  variant?:
    | 'all'
    | 'notices'
    | 'toast'
    | 'loading'
    | 'empty'
    | 'no-match'
    | 'unavailable'
    | 'error'
    | 'conflict';
}) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [retried, setRetried] = useState(false);
  return (
    <>
      {['all', 'notices', 'toast', 'loading'].includes(variant) && (
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-22 Feedback
          </Typography>
          {(variant === 'all' || variant === 'notices') && (
            <>
              <Notice tone="success" title="Saved" message="Your changes have been saved." />
              <Notice
                tone="warning"
                title="Review required"
                message="One required field is missing."
              />
              <Notice tone="error" title="Upload failed" message="Try uploading the file again." />
              <Notice tone="info" title="Finalizing" message="Your PDF is being prepared." />
            </>
          )}
          {(variant === 'all' || variant === 'toast') && (
            <>
              <Button
                label="Show saved toast"
                onClick={() =>
                  setToast({ tone: 'success', title: 'Saved toast', message: 'Draft saved.' })
                }
              />
              <Button
                label="Show error toast"
                onClick={() =>
                  setToast({ tone: 'error', title: 'Error toast', message: 'Could not save.' })
                }
              />
              <Toast message={toast} onDismiss={() => setToast(null)} />
            </>
          )}
          {(variant === 'all' || variant === 'loading') && (
            <>
              <Button label="Save" pendingLabel="Saving..." />
              <LoadingState label="Loading documents" />
            </>
          )}
        </section>
      )}
      {['all', 'empty', 'no-match', 'unavailable', 'error', 'conflict'].includes(variant) && (
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-23 Content states
          </Typography>
          {(variant === 'all' || variant === 'empty') && (
            <ContentState
              kind="empty"
              title="No documents yet"
              message="Create your first request."
              action={{
                label: 'New document',
                onSelect: () =>
                  setToast({ tone: 'info', title: 'New document', message: 'Sample action.' }),
              }}
            />
          )}
          {(variant === 'all' || variant === 'no-match') && (
            <ContentState
              kind="no-match"
              title="No matching documents"
              message="Try changing your filters."
            />
          )}
          {(variant === 'all' || variant === 'unavailable') && (
            <ContentState
              kind="unavailable"
              title="Link expired"
              message="Ask the document owner for a new link."
            />
          )}
          {(variant === 'all' || variant === 'error') && (
            <ContentState
              kind="error"
              title="Could not load"
              message="Please try again."
              action={{ label: 'Retry', onSelect: () => setRetried(true) }}
            />
          )}
          {(variant === 'all' || variant === 'conflict') && (
            <ContentState
              kind="conflict"
              title="Changes conflict"
              message="Review the latest version before continuing."
            />
          )}
          {retried && <p>Retry requested.</p>}
          {variant === 'empty' && <Toast message={toast} onDismiss={() => setToast(null)} />}
        </section>
      )}
    </>
  );
}
