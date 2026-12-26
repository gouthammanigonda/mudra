import { Select } from 'antd';
import { useState, type ReactNode } from 'react';
import { Field } from '../fields/Field';
import { labelSelectPopup } from '../fields/labelSelectPopup';
import { Button, Link, TextInput, Typography } from '../index';
import './theme-patterns.scss';

export type CatalogEntry = {
  id: string;
  name: string;
  category: string;
  variants: string;
  tokens: readonly string[];
  accessibility?: string;
  specimen?: ReactNode;
  specimenHref?: string;
};

export function ComponentCatalog({ entries }: { entries: readonly CatalogEntry[] }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [selectedId, setSelectedId] = useState('');
  const categories = [...new Set(entries.map((entry) => entry.category))];
  const matching = entries.filter((entry) => {
    const text = (entry.id + ' ' + entry.name).toLowerCase();
    return (
      (category === 'all' || entry.category === category) &&
      text.includes(query.toLowerCase().trim())
    );
  });
  const selected = matching.find((entry) => entry.id === selectedId) ?? matching[0];

  return (
    <section className="mudra-theme-panel" aria-label="Component catalog">
      <Typography as="h3" role="card-title">
        Component catalog
      </Typography>
      <TextInput label="Search components" kind="search" value={query} onValueChange={setQuery} />
      <Field label="Category">
        {(attributes) => (
          <Select<string>
            id={attributes.id}
            aria-label="Category"
            popupRender={labelSelectPopup('Category')}
            aria-required={attributes.required}
            aria-invalid={attributes['aria-invalid']}
            aria-describedby={attributes['aria-describedby']}
            disabled={attributes.disabled}
            className="mudra-field-control mudra-antd-field"
            virtual={false}
            value={category}
            options={[
              { label: 'All categories', value: 'all' },
              ...categories.map((name) => ({ label: name, value: name })),
            ]}
            onChange={setCategory}
          />
        )}
      </Field>
      <div
        className="mudra-theme-actions mudra-catalog-results"
        role="group"
        aria-label="Matching components"
      >
        {matching.map((entry) => (
          <Button
            key={entry.id}
            label={entry.id + ' ' + entry.name}
            variant="secondary"
            aria-pressed={entry.id === selected?.id}
            onClick={() => setSelectedId(entry.id)}
          />
        ))}
      </div>
      {/* Keep the status mounted so filtering updates an existing live region. */}
      <p
        role="status"
        aria-label="Search feedback"
        className={selected ? 'mudra-visually-hidden' : undefined}
      >
        {selected ? '' : 'No matching components.'}
      </p>
      {selected && (
        <div className="mudra-theme-panel" role="group" aria-label={selected.name + ' details'}>
          <Typography as="h4" role="card-title">
            {selected.name}
          </Typography>
          <p>{selected.variants}</p>
          <p>Tokens</p>
          <ul>
            {selected.tokens.map((token) => (
              <li key={token}>
                <code>{token}</code>
              </li>
            ))}
          </ul>
          {selected.accessibility && <p>{selected.accessibility}</p>}
          {selected.specimen}
          {selected.specimenHref && (
            <Link
              href={selected.specimenHref}
              label={'Open ' + selected.name + ' specimens'}
              background="surface"
            />
          )}
        </div>
      )}
    </section>
  );
}
