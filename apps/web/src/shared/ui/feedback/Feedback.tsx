import { Button } from '../Button';
import { Icon } from '../Icon';

export type FeedbackTone = 'success' | 'warning' | 'error' | 'info';
type Props = {
  title: string;
  message: string;
  tone: FeedbackTone;
  onDismiss?: () => void;
};

const symbols = { warning: '!', info: 'i' } as const;

/** Persistent feedback is not automatically announced on every render. */
export function Notice({ title, message, tone, onDismiss }: Props) {
  return (
    <div className={`mudra-notice mudra-notice--${tone}`}>
      <span className="mudra-notice-symbol" aria-hidden="true">
        {tone === 'success' || tone === 'error' ? (
          <Icon name={tone === 'success' ? 'check' : 'close'} size={20} />
        ) : (
          symbols[tone]
        )}
      </span>
      <div className="mudra-notice-copy">
        <strong>{title}</strong>
        <p>{message}</p>
      </div>
      {onDismiss && (
        <Button
          label={`Dismiss ${title}`}
          variant="icon"
          icon="close"
          onClick={onDismiss}
        />
      )}
    </div>
  );
}

/** Keep mounted before a message changes; one announcement channel per event. */
export function Announcement({
  message,
  urgent = false,
}: {
  message: string;
  urgent?: boolean;
}) {
  return (
    <div
      className="mudra-visually-hidden"
      role={urgent ? 'alert' : 'status'}
      aria-atomic="true"
    >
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
      <Announcement urgent message={urgent && message ? message.title + '. ' + message.message : ''} />
      {message && (
        <div className="mudra-toast">
          <Notice {...message} onDismiss={onDismiss} />
        </div>
      )}
    </>
  );
}
