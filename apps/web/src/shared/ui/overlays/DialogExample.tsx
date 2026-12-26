import { useRef, useState } from 'react';
import { Button } from '../Button';
import { Dialog } from './ScopedOverlay';

export const dialogExampleVariants = ['default', 'wide', 'pending', 'no-footer'] as const;
export type DialogExampleVariant = (typeof dialogExampleVariants)[number];

/** Focused Dialog (Modal) specimen for the developer catalog without Sheet controls. */
export function DialogExample({ variant = 'default' }: { variant?: DialogExampleVariant }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('Closed');
  const trigger = useRef<HTMLButtonElement>(null);
  const pending = variant === 'pending';
  const close = () => {
    setStatus('Closed');
    setOpen(false);
  };

  return (
    <div className="mudra-disclosure">
      <Button
        ref={trigger}
        label={pending ? 'Open pending dialog' : 'Open dialog'}
        variant={pending ? 'destructive' : 'secondary'}
        onClick={() => setOpen(true)}
      />
      <p role="status">State: {status}</p>
      <Dialog
        title={variant === 'wide' ? 'Review document details' : 'Confirm action'}
        wide={variant === 'wide'}
        pending={pending}
        open={open}
        onClose={close}
        onClosed={() => trigger.current?.focus()}
        footer={
          variant === 'no-footer' ? undefined : (
            <div className="mudra-overlay-actions">
              <Button
                label="Cancel action"
                variant="secondary"
                disabled={pending}
                onClick={close}
              />
              <Button
                label="Confirm action"
                variant={pending ? 'destructive' : 'primary'}
                {...(pending ? { pendingLabel: 'Working…' } : {})}
                onClick={() => {
                  setStatus('Confirmed');
                  setOpen(false);
                }}
              />
              {pending && (
                <Button
                  label="Finish sample"
                  variant="secondary"
                  onClick={() => {
                    setStatus('Confirmed');
                    setOpen(false);
                  }}
                />
              )}
            </div>
          )
        }
      >
        Synthetic dialog content. No documents are modified.
      </Dialog>
    </div>
  );
}
