import { getPresetEditableTheme, presetNames } from '@mudra/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from '../shared/theme/ThemeScope';
import { Typography } from '../shared/ui';
import type { CoreSpecimenProps } from '../shared/ui/specimens/CoreSpecimens';
import '../shared/ui/specimens/specimens.scss';
import { ComponentCatalog } from '../shared/ui/theme-patterns/ComponentCatalog';
import { getSourceSpecimens } from '../shared/ui/theme-patterns/SourceSpecimens';
import { getCatalogEntries } from '../shared/ui/theme-patterns/catalogEntries';
import { ThemeCardSpecimen } from '../shared/ui/theme-patterns/ThemeCardSpecimen';
import { StudioSpecimen } from '../shared/ui/theme-patterns/StudioSpecimen';
import { getThemeSpecimens } from '../shared/ui/theme-patterns/ThemeCatalog';

import { getDocumentSpecimens } from '../features/documents';

function CatalogSpecimen({ preset, density }: CoreSpecimenProps) {
  const specimens = {
    ...getSourceSpecimens(),
    ...getDocumentSpecimens(),
    ...getThemeSpecimens({ preset, density }),
  };
  const entries = getCatalogEntries(preset, density).map((entry) => ({
    ...entry,
    specimen: specimens[entry.id],
  }));
  return <ComponentCatalog entries={entries} />;
}

export function ThemePatterns({ preset, density }: CoreSpecimenProps) {
  return (
    <ThemeScope
      mode="preview"
      selection={{
        kind: 'custom',
        preset,
        editable: { ...getPresetEditableTheme(preset), density },
      }}
    >
      <main className="mudra-specimens">
        <Typography as="h1" role="page-title">
          Theme and showcase patterns
        </Typography>
        <p>Synthetic specimens. No account settings are changed.</p>
        <div id="theme-cards">
          <ThemeCardSpecimen preset={preset} density={density} />
        </div>
        <section className="mudra-specimen-panel" id="theme-studio">
          <Typography as="h2" role="section-title">
            CMP-35 Theme Studio
          </Typography>
          <StudioSpecimen key={preset + density} preset={preset} density={density} />
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-36 Component catalog
          </Typography>
          <CatalogSpecimen preset={preset} density={density} />
        </section>
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Theme/Presentation',
  component: ThemePatterns,
  args: { preset: 'Light', density: 'Default' },
  argTypes: {
    preset: { control: 'select', options: [...presetNames] },
    density: { control: 'select', options: ['Compact', 'Default', 'Comfortable'] },
  },
} satisfies Meta<typeof ThemePatterns>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Specimens: Story = {};
