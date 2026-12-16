import { getPresetEditableTheme, type Density, type Preset } from '@mudra/design-tokens';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import {
  Button,
  DocumentIllustration,
  Icon,
  Link,
  Typography,
  type IconName,
  type TypographyRole,
} from '../index';
import './specimens.scss';

export const typographySpecimens: readonly { role: TypographyRole; text: string }[] = [
  { role: 'hero', text: 'Make your mark.' },
  { role: 'page-title', text: 'Documents' },
  { role: 'metric', text: '24' },
  { role: 'section-title', text: 'Recent documents' },
  { role: 'card-title', text: 'Service agreement' },
  { role: 'body', text: 'Manage documents and signatures.' },
  { role: 'long-reading', text: 'Sample document content for component review.' },
  { role: 'label', text: 'Document title' },
  { role: 'supporting', text: 'Choose a document to continue.' },
  { role: 'metadata', text: 'Updated today · 2 recipients' },
  { role: 'eyebrow', text: 'DOCUMENT WORKSPACE' },
];

const iconSpecimens: readonly { name: IconName; label: string }[] = [
  { name: 'mail', label: 'mail' },
  { name: 'file', label: 'file' },
  { name: 'check', label: 'check' },
  { name: 'plus', label: 'plus' },
  { name: 'minus', label: 'minus' },
  { name: 'search', label: 'search' },
  { name: 'arrow', label: 'arrow' },
  { name: 'chevron', label: 'chevron' },
  { name: 'warning', label: 'warning' },
  { name: 'upload', label: 'upload' },
  { name: 'pen', label: 'pen' },
  { name: 'close', label: 'close' },
  { name: 'more', label: 'more' },
  { name: 'clock', label: 'clock' },
  { name: 'grid', label: 'grid' },
  { name: 'settings', label: 'settings' },
  { name: 'menu', label: 'menu' },
  { name: 'external', label: 'external' },
  { name: 'eye', label: 'eye' },
];

export type CoreSpecimenProps = { preset: Preset; density: Density; family?: string };

/** Synthetic specimens shared with the future developer showcase, not a product route. */
export function CoreSpecimens({ preset, density, family }: CoreSpecimenProps) {
  const Container = family ? 'div' : 'main';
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
      <Container className={family ? 'mudra-specimens mudra-specimens--single' : 'mudra-specimens'}>
        {!family && (
          <Typography as="h1" role="page-title">
            Mudra core components
          </Typography>
        )}
        {(!family || family === 'CMP-01') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-01">
            <Typography as="h2" role="section-title">
              CMP-01 Typography
            </Typography>
            {typographySpecimens.map(({ role, text }) => (
              <div className="mudra-type-specimen" key={role}>
                <Typography as="span" role="metadata">
                  {role}
                </Typography>
                <Typography as="p" role={role}>
                  {text}
                </Typography>
              </div>
            ))}
            <div className="mudra-mark-specimens">
              {['Allura', 'Dancing Script', 'Caveat'].map((family) => (
                <div className="mudra-mark-specimen" key={family}>
                  <Typography as="p" role="label">
                    {family}
                  </Typography>
                  <p className="mudra-mark-specimen-text" data-mark-font={family}>
                    Alex Morgan
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
        {(!family || family === 'CMP-02') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-02">
            <Typography as="h2" role="section-title">
              CMP-02 Icons
            </Typography>
            <div className="mudra-icon-specimens">
              {iconSpecimens.map(({ name, label }) => (
                <div key={name}>
                  <Icon name={name} {...(name === 'check' ? { label: 'Complete' } : {})} />
                  <Typography as="span" role="metadata">
                    {label}
                  </Typography>
                </div>
              ))}
            </div>
            <div className="mudra-specimen-row" role="group" aria-label="Icon sizes">
              <Icon name="file" size={16} />
              <Icon name="file" size={20} />
              <Icon name="file" size={24} />
            </div>
            <div className="mudra-brand-specimens">
              <div className="mudra-mark-specimen">
                <Typography as="p" role="label">
                  Original illustration
                </Typography>
                <div className="mudra-specimen-art">
                  <DocumentIllustration />
                </div>
              </div>
              <div className="mudra-mark-specimen">
                <Typography as="p" role="label">
                  Wordmark
                </Typography>
                <p className="mudra-specimen-wordmark">
                  mudra<span>.</span>
                </p>
                <p>Make your mark.</p>
              </div>
            </div>
          </section>
        )}
        {(!family || family === 'CMP-03') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-03">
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
        )}
        {(!family || family === 'CMP-04') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-04">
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
        )}
        {(!family || family === 'CMP-04') && (
          <Link href="#details" label="Canvas link" background="canvas" />
        )}
      </Container>
    </ThemeScope>
  );
}
