import { Button, Typography, Notice } from '../index';
import type { CoreSpecimenProps } from '../specimens/CoreSpecimens';
import { ComponentCatalog } from './ComponentCatalog';
import { getCatalogEntries } from './catalogEntries';

/** A finite nested specimen: never recursively embed the complete developer catalog. */
export function CatalogExample({ preset, density }: CoreSpecimenProps) {
  const entries = getCatalogEntries(preset, density)
    .filter((entry) => ['CMP-01', 'CMP-03', 'CMP-22'].includes(entry.id))
    .map((entry) => ({
      ...entry,
      specimen:
        entry.id === 'CMP-01' ? (
          <Typography as="p" role="body">
            Example text
          </Typography>
        ) : entry.id === 'CMP-03' ? (
          <Button label="Example action" />
        ) : (
          <Notice tone="info" title="Sample notice" message="Synthetic example." />
        ),
    }));
  return <ComponentCatalog entries={entries} />;
}
