import { Avatar, Button as AntButton, Dropdown } from 'antd';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '../Button';

type DisclosureProps = {
  label: string;
  children: (close: () => void) => ReactNode;
};

/** Disclosure with normal button/tab semantics, not an ARIA application menu. */
function Disclosure({ label, children }: DisclosureProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  return (
    <div
      className="mudra-disclosure"
      ref={root}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <Button
        ref={trigger}
        label={label}
        variant="secondary"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      />
      <div id={id} className="mudra-disclosure-panel" hidden={!open}>
        {open && children(close)}
      </div>
    </div>
  );
}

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
  const id = useId();
  if (new Set(actions.map((action) => action.id)).size !== actions.length) {
    throw new Error('Overflow actions require unique identifiers');
  }

  function closeAndRestoreFocus() {
    setOpen(false);
    trigger.current?.focus();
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
        onOpenChange={(visible) => setOpen(visible)}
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
  return <Disclosure label={label}>{() => children}</Disclosure>;
}

/** Supplemental text only; essential instructions remain visible outside tooltips. */
export function HelpTooltip({ label, text }: { label: string; text: string }) {
  const id = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const open = (hovered || focused) && !dismissed;
  return (
    <div
      className="mudra-help-tooltip"
      onPointerEnter={() => {
        setHovered(true);
        setDismissed(false);
      }}
      onPointerLeave={() => setHovered(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          setDismissed(true);
        }
      }}
    >
      <Button
        label={label}
        variant="secondary"
        aria-describedby={id}
        onFocus={() => {
          setFocused(true);
          setDismissed(false);
        }}
        onBlur={() => setFocused(false)}
      />
      <span
        id={id}
        role="tooltip"
        className={open ? 'mudra-tooltip-visible' : 'mudra-visually-hidden'}
      >
        {text}
      </span>
    </div>
  );
}
