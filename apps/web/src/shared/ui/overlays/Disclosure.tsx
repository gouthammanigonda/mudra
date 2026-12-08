import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '../Button';

type DisclosureProps = {
  label: string;
  children: (close: () => void) => ReactNode;
  avatarInitials?: string | undefined;
};

/** Disclosure with normal button/tab semantics, not an ARIA application menu. */
function Disclosure({ label, children, avatarInitials }: DisclosureProps) {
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
      {avatarInitials ? (
        <button
          ref={trigger}
          type="button"
          className="mudra-avatar"
          aria-label={label + ' ' + avatarInitials}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((value) => !value)}
        >
          {avatarInitials}
        </button>
      ) : (
        <Button
          ref={trigger}
          label={label}
          variant="secondary"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((value) => !value)}
        />
      )}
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

/** Explicitly labelled actions with native keyboard navigation and no hover dependency. */
export function OverflowMenu({
  label = 'More actions',
  actions,
  avatarInitials,
}: {
  label?: string;
  actions: readonly OverflowAction[];
  avatarInitials?: string;
}) {
  if (new Set(actions.map((action) => action.id)).size !== actions.length) {
    throw new Error('Overflow actions require unique identifiers');
  }
  return (
    <Disclosure label={label} avatarInitials={avatarInitials}>
      {(close) =>
        actions.map((action) => (
          <Button
            key={action.id}
            label={action.label}
            variant="tertiary"
            disabled={action.disabled}
            onClick={() => {
              close();
              action.onSelect();
            }}
          />
        ))
      }
    </Disclosure>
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
