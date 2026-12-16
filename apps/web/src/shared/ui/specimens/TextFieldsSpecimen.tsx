import { getPresetEditableTheme } from '@mudra/design-tokens';
import { useState } from 'react';
import { ThemeScope } from '../../theme/ThemeScope';
import { Textarea, TextInput, Typography } from '../index';
import type { CoreSpecimenProps } from './CoreSpecimens';
import './specimens.scss';

export function TextFieldSpecimens({ preset, density, family }: CoreSpecimenProps) {
  const Container = family ? 'div' : 'main';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('not-an-email');
  const [password, setPassword] = useState('');
  const [search, setSearch] = useState('');
  const [number, setNumber] = useState('14');
  const [hex, setHex] = useState('#123456');
  const [message, setMessage] = useState('');
  const [invalidMessage, setInvalidMessage] = useState('');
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
            Text fields
          </Typography>
        )}
        {(!family || family === 'CMP-05') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-05">
            <Typography as="h2" role="section-title">
              CMP-05 Text input
            </Typography>
            <TextInput
              label="Document title"
              value={name}
              onValueChange={setName}
              required
              hint="Give the document a clear title."
              maxLength={120}
              placeholder="Service agreement"
            />
            <TextInput
              label="Email"
              kind="email"
              value={email}
              onValueChange={setEmail}
              error={email.includes('@') ? undefined : 'Enter a valid email address.'}
            />
            <TextInput
              label="Password"
              kind="password"
              value={password}
              onValueChange={setPassword}
              allowPasswordReveal
              autoComplete="new-password"
            />
            <TextInput
              label="Search"
              kind="search"
              value={search}
              onValueChange={setSearch}
              size="small"
            />
            <TextInput
              label="Font size"
              kind="number"
              value={number}
              onValueChange={setNumber}
              min={14}
              max={18}
              step={1}
              size="large"
            />
            <TextInput label="Primary color" kind="hex" value={hex} onValueChange={setHex} />
            <TextInput
              label="Read-only title"
              value="Sample document"
              onValueChange={() => undefined}
              readOnly
            />
            <TextInput
              label="Unavailable input"
              value=""
              onValueChange={() => undefined}
              disabled
            />
            <TextInput
              label="Loading input (example)"
              value="Service agreement"
              onValueChange={() => undefined}
              disabled
              hint="Checking… (synthetic loading state)"
            />
            <Typography as="p" role="supporting">
              Hover or focus the enabled fields to inspect their interactive states.
            </Typography>
          </section>
        )}
        {(!family || family === 'CMP-06') && (
          <section className="mudra-specimen-panel" data-specimen-family="CMP-06">
            <Typography as="h2" role="section-title">
              CMP-06 Textarea
            </Typography>
            <Textarea
              label="Message"
              value={message}
              onValueChange={setMessage}
              maxLength={1000}
              hint="Optional message for a recipient."
            />
            <Textarea
              label="Required message"
              value={invalidMessage}
              onValueChange={setInvalidMessage}
              required
              maxLength={1000}
              error={invalidMessage.trim() ? undefined : 'Enter a message.'}
            />
            <Textarea
              label="Read-only message"
              value="Sample content"
              onValueChange={() => undefined}
              readOnly
            />
            <Textarea
              label="Unavailable message"
              value=""
              onValueChange={() => undefined}
              disabled
            />
          </section>
        )}
      </Container>
    </ThemeScope>
  );
}
