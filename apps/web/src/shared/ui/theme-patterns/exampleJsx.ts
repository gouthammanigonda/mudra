/** Serialize only trusted, source-owned example props, never live user input. */
export function exampleJsx(component: string, props: object): string {
  const entries = Object.entries(props);
  const children = entries.find(([key]) => key === 'children')?.[1];
  const attributes = entries
    .filter(([key, value]) => key !== 'children' && value !== undefined)
    .map(([key, value]) => {
      if (value === true) return key;
      if (typeof value === 'string' && !/["<>&\\\n\r]/.test(value)) {
        return key + '=' + JSON.stringify(value);
      }
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        return key + '={' + JSON.stringify(value) + '}';
      }
      throw new Error('Example props must be literal primitives: ' + key);
    });
  const opening = '<' + component + (attributes.length ? ' ' + attributes.join(' ') : '');
  if (children === undefined) return opening + ' />';
  if (typeof children !== 'string') throw new Error('Example children must be text');
  return opening + '>{' + JSON.stringify(children) + '}</' + component + '>';
}

export function exampleSnippet(component: string, props: object): string {
  return 'import { ' + component + " } from './shared/ui';\n\n" + exampleJsx(component, props);
}

export function controlledSnippet(component: string, props: { value: string }): string {
  const { value, ...rest } = props;
  const jsx = exampleJsx(component, rest).replace(
    ' />',
    ' value={value} onValueChange={setValue} />',
  );
  return [
    "import { useState } from 'react';",
    'import { ' + component + " } from './shared/ui';",
    '',
    'export function Example() {',
    '  const [value, setValue] = useState(' + JSON.stringify(value) + ');',
    '  return ' + jsx + ';',
    '}',
  ].join('\n');
}
