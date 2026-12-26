import { useRef, useState } from 'react';
import {
  Button,
  ContextPopover,
  Dialog,
  HelpTooltip,
  OverflowMenu,
  Sheet,
  Typography,
} from '../index';

export function OverlayExamples({
  variant = 'all',
}: {
  variant?:
    | 'all'
    | 'menu'
    | 'account'
    | 'popover'
    | 'tooltip'
    | 'confirmation'
    | 'wide'
    | 'pending'
    | 'sheet'
    | 'left';
}) {
  const [selection, setSelection] = useState('None');
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const dialogTrigger = useRef<HTMLButtonElement>(null);
  const sheetTrigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      {['all', 'menu', 'account', 'popover', 'tooltip'].includes(variant) && (
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-20 Menus and help
          </Typography>
          {(variant === 'all' || variant === 'menu' || variant === 'account') && (
            <OverflowMenu
              {...(variant === 'account' ? { label: 'Account menu', avatarInitials: 'AM' } : {})}
              actions={[
                { id: 'rename', label: 'Rename', onSelect: () => setSelection('Rename') },
                { id: 'duplicate', label: 'Duplicate', onSelect: () => setSelection('Duplicate') },
                { id: 'archive', label: 'Archive', disabled: true, onSelect: () => undefined },
              ]}
            />
          )}
          {(variant === 'all' || variant === 'popover') && (
            <ContextPopover label="Document information">
              Final PDF availability depends on completion.
            </ContextPopover>
          )}
          {(variant === 'all' || variant === 'tooltip') && (
            <HelpTooltip label="Help" text="The final PDF is available after completion." />
          )}
          {(variant === 'all' || variant === 'menu' || variant === 'account') && (
            <p role="status">Selected: {selection}</p>
          )}
        </section>
      )}
      {['all', 'confirmation', 'wide', 'pending', 'sheet', 'left'].includes(variant) && (
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-21 Dialog and sheet
          </Typography>
          {(variant === 'all' ||
            variant === 'confirmation' ||
            variant === 'wide' ||
            variant === 'pending') && (
            <Button
              ref={dialogTrigger}
              label="Open confirmation"
              variant="destructive"
              onClick={() => setDialog(true)}
            />
          )}
          {(variant === 'all' || variant === 'sheet' || variant === 'left') && (
            <Button
              ref={sheetTrigger}
              label="Open details sheet"
              variant="secondary"
              onClick={() => setSheet(true)}
            />
          )}
          <Dialog
            title="Confirm action"
            wide={variant === 'wide'}
            pending={variant === 'pending'}
            open={dialog}
            onClose={() => setDialog(false)}
            onClosed={() => dialogTrigger.current?.focus()}
            footer={
              <div className="mudra-overlay-actions">
                <Button
                  label="Cancel action"
                  variant="secondary"
                  disabled={variant === 'pending'}
                  onClick={() => setDialog(false)}
                />
                <Button
                  label="Confirm action"
                  variant="destructive"
                  {...(variant === 'pending' ? { pendingLabel: 'Working…' } : {})}
                  onClick={() => {
                    setSelection('Confirmed');
                    setDialog(false);
                  }}
                />
                {variant === 'pending' && (
                  <Button
                    label="Finish sample"
                    variant="secondary"
                    onClick={() => {
                      setSelection('Confirmed');
                      setDialog(false);
                    }}
                  />
                )}
              </div>
            }
          >
            Synthetic confirmation content. No documents are modified.
          </Dialog>
          <Sheet
            title="Document details"
            placement={variant === 'left' ? 'left' : 'right'}
            open={sheet}
            onClose={() => setSheet(false)}
            onClosed={() => sheetTrigger.current?.focus()}
            footer={<Button label="Done" onClick={() => setSheet(false)} />}
          >
            Synthetic document information.
          </Sheet>
          {variant !== 'all' && <p role="status">Selected: {selection}</p>}
        </section>
      )}
    </>
  );
}
