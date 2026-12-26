import { Alert } from 'antd';
import { Button } from '../Button';

export type FeedbackTone = 'success' | 'warning' | 'error' | 'info';
type Props = {
  title: string;
  message: string;
  tone: FeedbackTone;
  onDismiss?: () => void;
};

/** Persistent feedback is not automatically announced on every render. */
export function Notice({ title, message, tone, onDismiss }: Props) {
  return (
    <Alert
      className="mudra-notice"
      type={tone}
      variant="filled"
      role="group"
      aria-live="off"
      showIcon
      title={title}
      description={message}
      styles={{
        root: {
          backgroundColor: `var(--${tone}-tint)`,
          borderInlineStart: `3px solid var(--${tone})`,
          overflowWrap: 'anywhere',
          minWidth: 0,
        },
        icon: { color: `var(--${tone})` },
        title: { color: `var(--${tone})` },
        description: { color: `var(--${tone})` },
      }}
      action={
        onDismiss ? (
          <Button label={`Dismiss ${title}`} variant="icon" icon="close" onClick={onDismiss} />
        ) : undefined
      }
    />
  );
}

/** Keep mounted before a message changes; one announcement channel per event. */
export function Announcement({ message, urgent = false }: { message: string; urgent?: boolean }) {
  return (
    <div className="mudra-visually-hidden" role={urgent ? 'alert' : 'status'} aria-atomic="true">
      {message}
    </div>
  );
}

export type ToastMessage = Omit<Props, 'onDismiss'>;

/** Scope-local, persistent until dismissed; no global notification singleton. */
export function Toast({
  message,
  onDismiss,
}: {
  message: ToastMessage | null;
  onDismiss: () => void;
}) {
  const urgent = message?.tone === 'error';
  return (
    <>
      <Announcement message={!urgent && message ? message.title + '. ' + message.message : ''} />
      <Announcement
        urgent
        message={urgent && message ? message.title + '. ' + message.message : ''}
      />
      {message && (
        <div className="mudra-toast">
          <Notice {...message} onDismiss={onDismiss} />
        </div>
      )}
    </>
  );
}
