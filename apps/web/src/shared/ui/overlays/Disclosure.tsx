import { Avatar, Button as AntButton, Dropdown, Popover, Tooltip } from 'antd';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '../Button';

export type OverflowAction = {
  id: string;
  label: string;
  disabled?: boolean;
  onSelect: () => void;
};

/** Command actions use the vendor menu; route links stay in NavigationList. */
export function OverflowMenu({
  label = 'More actions',
  actions,
  avatarInitials,
}: {
  label?: string;
  actions: readonly OverflowAction[];
  avatarInitials?: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const id = useId();

  useEffect(() => {
    if (open || !restoreFocus.current) return;
    // Restore after the vendor menu has completed its keyboard event and close commit.
    const frame = requestAnimationFrame(() => {
      restoreFocus.current = false;
      const active = document.activeElement;
      if (active === document.body || document.getElementById(id)?.contains(active)) {
        trigger.current?.focus();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open, id]);
  if (new Set(actions.map((action) => action.id)).size !== actions.length) {
    throw new Error('Overflow actions require unique identifiers');
  }

  function closeAndRestoreFocus() {
    restoreFocus.current = true;
    setOpen(false);
  }

  return (
    <div
      className="mudra-disclosure"
      onKeyDownCapture={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          closeAndRestoreFocus();
        }
      }}
    >
      <Dropdown
        trigger={['click']}
        placement={avatarInitials ? 'bottomRight' : 'bottomLeft'}
        open={open}
        onOpenChange={(visible) => {
          if (visible) restoreFocus.current = false;
          setOpen(visible);
        }}
        autoFocus
        destroyOnHidden
        menu={{
          id,
          items: actions.map((action) => ({
            key: action.id,
            label: action.label,
            disabled: action.disabled ?? false,
          })),
          onClick: ({ key }) => {
            const action = actions.find((item) => item.id === key);
            if (!action || action.disabled) return;
            closeAndRestoreFocus();
            action.onSelect();
          },
        }}
      >
        <AntButton
          ref={(instance) => {
            let element: unknown = instance;
            if (instance && 'nativeElement' in instance) element = instance.nativeElement;
            trigger.current = element instanceof HTMLButtonElement ? element : null;
          }}
          htmlType="button"
          color="default"
          variant={avatarInitials ? 'text' : 'outlined'}
          shape={avatarInitials ? 'circle' : 'default'}
          className={
            avatarInitials
              ? 'mudra-account-trigger'
              : 'mudra-button mudra-button--secondary mudra-button--medium'
          }
          aria-label={avatarInitials ? label + ' ' + avatarInitials : label}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
        >
          {avatarInitials ? (
            <Avatar
              size={38}
              aria-hidden="true"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--text)',
                fontWeight: 'var(--type-label-weight)',
              }}
            >
              {avatarInitials}
            </Avatar>
          ) : (
            label
          )}
        </AntButton>
      </Dropdown>
    </div>
  );
}

export function ContextPopover({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const id = useId();

  return (
    <div
      className="mudra-disclosure"
      onKeyDownCapture={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !trigger.current?.contains(event.relatedTarget) &&
          !content.current?.contains(event.relatedTarget)
        ) {
          setOpen(false);
        }
      }}
    >
      <Popover
        trigger="click"
        placement="bottomLeft"
        open={open}
        onOpenChange={setOpen}
        destroyOnHidden
        content={
          <div
            id={id}
            ref={content}
            style={{ overflowWrap: 'anywhere', maxWidth: 'min(20rem, 80vw)' }}
          >
            {children}
          </div>
        }
      >
        <Button
          ref={trigger}
          label={label}
          variant="secondary"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
        />
      </Popover>
    </div>
  );
}

/** Supplemental text only; essential instructions remain visible outside tooltips. */
export function HelpTooltip({ label, text }: { label: string; text: string }) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const open = (focused || hovered) && !dismissed;
  return (
    <div
      className="mudra-disclosure"
      onFocusCapture={(event) => {
        if (event.target instanceof HTMLButtonElement) {
          setFocused(true);
          setDismissed(false);
        }
      }}
      onBlurCapture={() => setFocused(false)}
      onKeyDownCapture={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          setDismissed(true);
        }
      }}
    >
      <Tooltip
        title={text}
        trigger={['hover']}
        open={open}
        onOpenChange={setHovered}
        destroyOnHidden
      >
        <Button
          label={label}
          variant="secondary"
          aria-describedby={open ? undefined : id}
          onPointerEnter={() => {
            setHovered(true);
            setDismissed(false);
          }}
        />
      </Tooltip>
      <span id={id} className="mudra-visually-hidden">
        {text}
      </span>
    </div>
  );
}
