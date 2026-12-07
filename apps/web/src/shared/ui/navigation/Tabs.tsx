import { useId, type KeyboardEvent, type ReactNode } from 'react';

export type TabItem = { value: string; label: string; panel: ReactNode; disabled?: boolean };

type Props = {
  label: string;
  items: readonly TabItem[];
  value: string;
  onValueChange: (value: string) => void;
};

/** Automatic activation is suitable for local, immediately available panels. */
export function Tabs({ label, items, value, onValueChange }: Props) {
  const id = useId();
  const selected = items.findIndex((item) => item.value === value && !item.disabled);
  if (
    !label.trim() ||
    selected < 0 ||
    new Set(items.map((item) => item.value)).size !== items.length
  ) {
    throw new Error('Tabs require a label, unique items and an enabled selected tab');
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const enabled = items.flatMap((item, i) => (item.disabled ? [] : [i]));
    const position = enabled.indexOf(index);
    let next: number | undefined;
    if (event.key === 'Home') next = enabled[0];
    else if (event.key === 'End') next = enabled[enabled.length - 1];
    else if (event.key === 'ArrowRight') next = enabled[(position + 1) % enabled.length];
    else if (event.key === 'ArrowLeft') {
      next = enabled[(position - 1 + enabled.length) % enabled.length];
    }
    if (next === undefined) return;
    event.preventDefault();
    const target = items[next];
    if (!target) return;
    const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
      '[role="tab"]',
    );
    buttons?.[next]?.focus();
    onValueChange(target.value);
  }

  return (
    <div className="mudra-tabs">
      <div className="mudra-tab-list" role="tablist" aria-label={label}>
        {items.map((item, index) => (
          <button
            key={item.value}
            id={`${id}-tab-${index}`}
            type="button"
            role="tab"
            aria-controls={`${id}-panel-${index}`}
            aria-selected={index === selected}
            tabIndex={index === selected ? 0 : -1}
            disabled={item.disabled}
            onClick={() => onValueChange(item.value)}
            onKeyDown={(event) => navigate(event, index)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item, index) => (
        <div
          key={item.value}
          id={`${id}-panel-${index}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${index}`}
          hidden={index !== selected}
          tabIndex={0}
          className="mudra-tab-panel"
        >
          {index === selected ? item.panel : null}
        </div>
      ))}
    </div>
  );
}

type Segment = { value: string; label: string; disabled?: boolean };

type SegmentProps = {
  label: string;
  items: readonly Segment[];
  value: string;
  onValueChange: (value: string) => void;
};

/** A native radio group for modes/filters, not a fake tab interface. */
export function SegmentedControl({ label, items, value, onValueChange }: SegmentProps) {
  const id = useId();
  if (
    !label.trim() ||
    !items.some((item) => item.value === value && !item.disabled) ||
    new Set(items.map((item) => item.value)).size !== items.length
  ) {
    throw new Error('Segmented control requires a label and unique enabled selection');
  }

  return (
    <fieldset className="mudra-segment-group">
      <legend className="mudra-field-label">{label}</legend>
      <div className="mudra-segments">
        {items.map((item) => (
          <label key={item.value} className="mudra-segment">
            <input
              type="radio"
              name={id}
              value={item.value}
              checked={item.value === value}
              disabled={item.disabled}
              onChange={() => onValueChange(item.value)}
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
