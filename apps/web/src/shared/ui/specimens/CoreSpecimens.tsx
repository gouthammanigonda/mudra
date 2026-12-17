import { getPresetEditableTheme, type Density, type Preset } from '@mudra/design-tokens';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import {
  Button,
  DocumentIllustration,
  Icon,
  Link,
  Typography,
} from '../index';
import { typographySpecimens } from '../Typography';
import './specimens.scss';

export type CoreSpecimenProps = { preset: Preset; density: Density };

/** Synthetic specimens shared with the future developer showcase, not a product route. */
export function CoreSpecimens({ preset, density }: CoreSpecimenProps) {
  const [count, setCount] = useState(0);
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
          Mudra core components
        </Typography>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-01 Typography
          </Typography>
          {typographySpecimens.map(({ role, text }) => (
            <Typography key={role} as="p" role={role}>
              {text}
            </Typography>
          ))}
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-02 Icons
          </Typography>
          <div className="mudra-specimen-row">
            <Icon name="file" size={16} />
            <Icon name="file" size={20} />
            <Icon name="file" size={24} />
            <Icon name="check" label="Complete" />
            <Icon name="plus" />
            <Icon name="search" />
            <Icon name="upload" />
            <Icon name="pen" />
            <Icon name="close" />
            <Icon name="more" />
            <Icon name="clock" />
            <Icon name="arrow" />
            <Icon name="external" />
          </div>
          <div className="mudra-specimen-art">
            <DocumentIllustration />
          </div>
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-03 Buttons
          </Typography>
          <div className="mudra-specimen-row">
            <Button label="Continue" onClick={() => setCount((value) => value + 1)} />
            <Button label="Cancel" variant="secondary" />
            <Button label="Learn more" variant="tertiary" />
            <Button label="Delete document" variant="destructive" />
            <Button label="Document actions" variant="icon" icon="more" />
          </div>
          <p role="status">Activations: {count}</p>
          <div className="mudra-specimen-row">
            <Button label="Small" size="small" />
            <Button label="Medium" />
            <Button label="Large" size="large" />
            <Button label="Unavailable" disabled />
            <Button label="Send" pendingLabel="Sending..." />
          </div>
        </section>
        <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-04 Links
          </Typography>
          <div className="mudra-specimen-row">
            <Link href="#details" label="View details" background="surface" />
            <Link href="#details" label="External indicator" background="surface" external />
            <Link href="#details" label="Unavailable link" background="surface" disabled />
          </div>
          <Typography as="p" role="body" id="details">
            Synthetic link destination.
          </Typography>
        </section>
        <Link href="#details" label="Canvas link" background="canvas" />
      </main>
    </ThemeScope>
  );
}
