import type { ReactNode } from 'react';
import { Button } from '../Button';
import { TextInput } from '../fields/TextInput';

type Props = {
  label: string;
  searchLabel: string;
  query: string;
  onQueryChange: (query: string) => void;
  onReset: () => void;
  resetDisabled?: boolean;
  children: ReactNode;
};

/** No implicit requests or client-side filtering; the feature owns query state. */
export function FilterToolbar({
  label,
  searchLabel,
  query,
  onQueryChange,
  onReset,
  resetDisabled = false,
  children,
}: Props) {
  return (
    <section aria-label={label} className="mudra-filter-toolbar">
      <TextInput
        label={searchLabel}
        kind="search"
        value={query}
        onValueChange={onQueryChange}
        placeholder={searchLabel}
      />
      {children}
      <Button
        label="Clear filters"
        variant="tertiary"
        disabled={resetDisabled}
        onClick={onReset}
      />
    </section>
  );
}
