import { getPresetEditableTheme, presetNames, type Preset } from '@mudra/design-tokens';
import { useState } from 'react';
import { Typography } from '../index';
import type { CoreSpecimenProps } from '../specimens/CoreSpecimens';
import { ThemeCard } from './ThemeCard';

export function ThemeCardSpecimen({ preset, density, variant = 'all' }: CoreSpecimenProps & { variant?: 'all' | 'presets' | 'custom' | 'pending' }) {
  const [active, setActive] = useState<Preset>(preset);
  const [message, setMessage] = useState('');
  return (
    <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-34 Theme cards
          </Typography>
          <div className="mudra-theme-grid">
            {variant !== 'custom' && variant !== 'pending' && presetNames.map((name) => (
              <ThemeCard
                key={name}
                name={name}
                preset={name}
                active={name === active}
                onApply={() => setActive(name)}
                onCustomize={() => setMessage('Customize ' + name)}
              />
            ))}
            {(variant === "all" || variant === "custom" || variant === "pending") && <ThemeCard
              name="Example custom"
              preset={preset}
              editable={{ ...getPresetEditableTheme(preset), density }}
              active={false}
              pending={variant === "pending"}
              onApply={() => setMessage('Custom apply requested')}
              onCustomize={() => setMessage('Edit requested')}
              actions={['Rename', 'Duplicate', 'Export', 'Delete'].map((name) => ({
                id: name,
                label: name,
                onSelect: () => setMessage(name + ' requested'),
              }))}
            />}
          </div>
          <p role="status" aria-label="Card action feedback">
            {message}
          </p>
        </section>
  );
}
