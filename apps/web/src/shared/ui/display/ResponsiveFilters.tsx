import { useRef, useState, type ComponentProps } from 'react';
import { Button } from '../Button';
import { TextInput } from '../fields/TextInput';
import { useWorkspaceViewport } from '../navigation/viewport';
import { Sheet } from '../overlays/ScopedOverlay';
import { FilterToolbar } from './FilterToolbar';

type Props = ComponentProps<typeof FilterToolbar>;

function MobileFilters({
  label,
  searchLabel,
  query,
  onQueryChange,
  onReset,
  resetDisabled,
  children,
}: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <section aria-label={label} className="mudra-mobile-filters">
      <TextInput
        label={searchLabel}
        kind="search"
        value={query}
        onValueChange={onQueryChange}
        placeholder={searchLabel}
      />
      <Button
        ref={trigger}
        label="Filters"
        variant="secondary"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      />
      <Sheet
        title="Filters"
        open={open}
        onClose={() => setOpen(false)}
        onClosed={() => trigger.current?.focus()}
        footer={
          <div className="mudra-overlay-actions">
            <Button
              label="Clear filters"
              variant="tertiary"
              disabled={resetDisabled ?? false}
              onClick={onReset}
            />
            <Button label="Done" onClick={() => setOpen(false)} />
          </div>
        }
      >
        <div className="mudra-filter-fields">{children}</div>
      </Sheet>
    </section>
  );
}

/** One set of controlled filter values; changing viewport does not reset feature state. */
export function ResponsiveFilters(props: Props) {
  const viewport = useWorkspaceViewport();
  return viewport === 'mobile' ? <MobileFilters {...props} /> : <FilterToolbar {...props} />;
}
