import {
  getPresetEditableTheme,
  presetNames,
  resolveTheme,
  type Density,
  type Preset,
} from '@mudra/design-tokens';
import { useState, type ReactNode } from 'react';
import { DocumentPatterns } from '../../features/documents/index';
import { PdfPatterns } from '../../shared/pdf/PdfPatternsSpecimen';
import { SigningPatterns } from '../../shared/pdf/SigningPatternsSpecimen';
import { ThemeScope } from '../../shared/theme/ThemeScope';
import { getThemeVariables } from '../../shared/styles/themeVariables';
import {
  Button,
  DocumentIllustration,
  Link,
  Notice,
  Select,
  TextInput,
  Typography,
  WorkspaceShell,
} from '../../shared/ui';
import { CoreSpecimens, type CoreSpecimenProps } from '../../shared/ui/specimens/CoreSpecimens';
import { TextFieldSpecimens } from '../../shared/ui/specimens/TextFieldsSpecimen';
import { ChoiceSpecimens } from '../../shared/ui/specimens/ChoicesSpecimen';
import { DateThemeSpecimens } from '../../shared/ui/specimens/DateThemeSpecimen';
import { NavigationSpecimens } from '../../shared/ui/specimens/NavigationSpecimen';
import { WorkspaceSpecimens } from '../../shared/ui/specimens/WorkspaceSpecimen';
import { DisplaySpecimens } from '../../shared/ui/specimens/DisplaySpecimen';
import { ListSpecimens } from '../../shared/ui/specimens/ListsSpecimen';
import { OverlaySpecimens } from '../../shared/ui/specimens/OverlaysSpecimen';
import { FeedbackSpecimens } from '../../shared/ui/specimens/FeedbackSpecimen';
import { UploadSpecimens } from '../../shared/ui/specimens/UploadSpecimen';
import { ComponentCatalog } from '../../shared/ui/theme-patterns/ComponentCatalog';
import { getCatalogEntries } from '../../shared/ui/theme-patterns/catalogEntries';
import {
  ButtonSpecimen,
  StudioSpecimen,
} from '../../shared/ui/theme-patterns/ThemePatternsSpecimen';
import { ThemeCard } from '../../shared/ui/theme-patterns/ThemeCard';
import './showcase.scss';

const accessibilityByCategory: Record<string, string> = {
  Foundations:
    'Accessibility example: semantic headings, meaningful icon labels and readable contrast.',
  Actions:
    'Accessibility example: keyboard activation, visible focus and disabled/pending semantics.',
  Inputs:
    'Accessibility example: programmatic labels, keyboard input and errors that do not rely on color.',
  Navigation: 'Accessibility example: keyboard navigation, selected state and focus management.',
  Display:
    'Accessibility example: descriptive labels, responsive reflow and keyboard-operable actions.',
  Feedback:
    'Accessibility example: announced updates, explicit status text and focus return after overlays.',
  Documents:
    'Accessibility example: labelled actions and keyboard alternatives to drag operations.',
  'PDF and signing':
    'Accessibility example: non-drag alternatives, labelled fields and explicit confirmation.',
  Themes: 'Accessibility example: contrast validation, labelled controls and isolated preview.',
};

function CardExample({ preset, density }: CoreSpecimenProps) {
  const [active, setActive] = useState(false);
  const [action, setAction] = useState('');
  return (
    <div>
      <ThemeCard
        name="Example theme"
        preset={preset}
        editable={{ ...getPresetEditableTheme(preset), density }}
        active={active}
        onApply={() => setActive(true)}
        onCustomize={() => setAction('Customize requested — synthetic only')}
        actions={[
          {
            id: 'rename',
            label: 'Rename',
            onSelect: () => setAction('Rename requested — synthetic only'),
          },
        ]}
      />
      <Button
        label="Reset example"
        variant="secondary"
        onClick={() => {
          setActive(false);
          setAction('');
        }}
      />
      <p role="status">{action}</p>
    </div>
  );
}

function example(id: string, props: CoreSpecimenProps): ReactNode {
  const n = Number(id.slice(4));
  if (n === 3) return <ButtonSpecimen />;
  if (n <= 4) return <CoreSpecimens {...props} family={id} />;
  if (n <= 6) return <TextFieldSpecimens {...props} family={id} />;
  if (n <= 10) return <ChoiceSpecimens {...props} family={id} />;
  if (n <= 12) return <DateThemeSpecimens {...props} family={id} />;
  if (n === 13 || n === 15) return <NavigationSpecimens {...props} family={id} />;
  if (n === 14) return <WorkspaceSpecimens {...props} />;
  if (n <= 17) return <DisplaySpecimens {...props} family={id} />;
  if (n <= 19) return <ListSpecimens {...props} />;
  if (n <= 21) return <OverlaySpecimens {...props} />;
  if (n <= 23) return <FeedbackSpecimens {...props} />;
  if (n === 24) return <UploadSpecimens {...props} />;
  if (n <= 27) return <DocumentPatterns {...props} />;
  if (n <= 30) return <PdfPatterns {...props} />;
  if (n <= 33) return <SigningPatterns {...props} />;
  if (n === 34) return <CardExample {...props} />;
  if (n === 35) return <StudioSpecimen {...props} />;
  const theme = resolveTheme(props.preset, {
    ...getPresetEditableTheme(props.preset),
    density: props.density,
  });
  const variables = getThemeVariables(theme);
  return (
    <section className="mudra-showcase-token-inspector" aria-label="Token inspection">
      <p>Reference contract: primitive → semantic → component → UI.</p>
      <pre>{'--primary → --button-bg → Button'}</pre>
      <Typography as="h3" role="card-title">
        Token inspection
      </Typography>
      <pre data-token-colors>{JSON.stringify(theme.colors, null, 2)}</pre>
      <Typography as="h3" role="card-title">
        Resolved component variables
      </Typography>
      <pre data-token-variables>{JSON.stringify(variables, null, 2)}</pre>
    </section>
  );
}

/** UI-024 isolated demo composition. No routes, private data, backend calls or account mutations. */
export function DeveloperShowcase() {
  const [preset, setPreset] = useState<Preset>('Light');
  const [density, setDensity] = useState<Density>('Default');
  const [sampleTitle, setSampleTitle] = useState('');
  const [sampleOption, setSampleOption] = useState('Option 1');
  const [sampleAction, setSampleAction] = useState('');
  const theme = resolveTheme(preset, { ...getPresetEditableTheme(preset), density });
  const props = { preset, density };
  const entries = getCatalogEntries(preset, density).map(
    ({ id, name, category, variants, tokens }) => ({
      id,
      name,
      category,
      variants,
      tokens,
      accessibility:
        accessibilityByCategory[category] ??
        'Accessibility example: keyboard and labelled controls.',
      specimen: (
        <div key={id + preset + density} className="mudra-showcase-example" data-family={id}>
          <p>Interactive specimen · Related component families may share this example.</p>
          {example(id, props)}
        </div>
      ),
    }),
  );
  return (
    <ThemeScope mode="public">
      <WorkspaceShell
        name="Alex Morgan"
        initials="AM"
        homeHref="#showcase-intro"
        activeId="settings"
        items={[
          { id: 'dashboard', label: 'Dashboard', href: '#showcase-intro', icon: 'grid' },
          { id: 'documents', label: 'Documents', href: '#showcase-core', icon: 'file' },
          { id: 'settings', label: 'Settings', href: '#showcase-catalog', icon: 'settings' },
        ]}
        accountActions={[
          {
            id: 'profile',
            label: 'Profile',
            onSelect: () => setSampleAction('Synthetic profile action'),
          },
          {
            id: 'appearance',
            label: 'Appearance',
            onSelect: () => setSampleAction('Synthetic appearance action'),
          },
          {
            id: 'logout',
            label: 'Log out',
            onSelect: () => setSampleAction('Synthetic log-out action'),
          },
        ]}
      >
        <div className="mudra-showcase">
          <header className="mudra-showcase-heading">
            <Typography as="h1" role="page-title">
              Developer showcase
            </Typography>
            <p>
              Design reference · all {entries.length} component families. Synthetic examples only.
            </p>
          </header>
          <section className="mudra-showcase-panel" id="showcase-intro">
            <Typography as="h2" role="section-title">
              Mudra / Imprint
            </Typography>
            <div className="mudra-showcase-hero">
              <div>
                <Typography as="p" role="eyebrow">
                  THE SYSTEM BEHIND THE EXPERIENCE
                </Typography>
                <Typography as="h2" role="hero">
                  Make your mark<span>.</span>
                </Typography>
                <p>One design language. Five expressive themes.</p>
              </div>
              <div className="mudra-showcase-art">
                <DocumentIllustration variant="workspace" />
              </div>
            </div>
            <div className="mudra-theme-actions">
              {presetNames.map((name) => (
                <Button
                  key={name}
                  label={name}
                  variant="secondary"
                  aria-pressed={preset === name}
                  onClick={() => setPreset(name)}
                />
              ))}
            </div>
            <Select
              label="Preview density"
              value={density}
              options={['Compact', 'Default', 'Comfortable'].map((value) => ({
                label: value,
                value,
              }))}
              onValueChange={(value) => setDensity(value as Density)}
            />
            <p>Only the synthetic preview changes. The surrounding showcase remains Light.</p>
            <p>
              The complete component reference is included as design-system.html in the source
              package.
            </p>
            <Link
              href="#showcase-catalog"
              label="Explore all 36 component families"
              background="surface"
            />
          </section>
          <ThemeScope
            mode="preview"
            selection={{
              kind: 'custom',
              preset,
              editable: { ...getPresetEditableTheme(preset), density },
            }}
          >
            <section
              className="mudra-showcase-panel"
              id="showcase-core"
              aria-label="Core specimens"
            >
              <Typography as="h2" role="section-title">
                Core specimens
              </Typography>
              <div className="mudra-theme-actions">
                <Button
                  label="Primary"
                  onClick={() => setSampleAction('Primary example activated')}
                />
                <Button
                  label="Secondary"
                  variant="secondary"
                  onClick={() => setSampleAction('Secondary example activated')}
                />
                <Button
                  label="Tertiary"
                  variant="tertiary"
                  onClick={() => setSampleAction('Tertiary example activated')}
                />
                <Button
                  label="Destructive"
                  variant="destructive"
                  onClick={() =>
                    setSampleAction('Destructive example activated; nothing was deleted')
                  }
                />
                <Button
                  label="Add"
                  variant="icon"
                  icon="plus"
                  onClick={() => setSampleAction('Add example activated')}
                />
              </div>
              <div className="mudra-showcase-fields">
                <TextInput
                  label="Text input"
                  placeholder="Document title"
                  value={sampleTitle}
                  onValueChange={setSampleTitle}
                />
                <Select
                  label="Select"
                  value={sampleOption}
                  options={['Option 1', 'Option 2'].map((value) => ({ label: value, value }))}
                  onValueChange={setSampleOption}
                />
              </div>
              <Notice
                tone="success"
                title="Success"
                message="Example only: a saved draft would be acknowledged here."
              />
              <p role="status">{sampleAction}</p>
            </section>
            <section className="mudra-showcase-panel" aria-label="Theme tokens">
              <Typography as="h2" role="section-title">
                Theme tokens
              </Typography>
              <div className="mudra-showcase-swatches">
                {Object.entries(theme.colors).map(([name, value]) => (
                  <div key={name}>
                    <span style={{ background: value }} aria-hidden="true" />
                    <code>{name}</code>
                    <p>{value}</p>
                  </div>
                ))}
              </div>
              <p>Spacing: {theme.spacing.join(' · ')} px</p>
              <p>
                Control radius: {theme.radius.control}px · Card radius: {theme.radius.card}px
              </p>
              <p>
                Control height: {theme.density.controlMinHeight}px · Row height:{' '}
                {theme.density.rowMinHeight}px
              </p>
              <p>
                UI typeface: {theme.typography.uiFamily} · Display: {theme.typography.displayFamily}
              </p>
              <p>Shadow preset: {getPresetEditableTheme(preset).shadow}</p>
            </section>
            <div id="showcase-catalog">
              <ComponentCatalog entries={entries} />
            </div>
          </ThemeScope>
        </div>
      </WorkspaceShell>
    </ThemeScope>
  );
}
