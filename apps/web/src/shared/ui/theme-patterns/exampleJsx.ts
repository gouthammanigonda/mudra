function literal(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(literal).join(', ') + ']';
  if (
    typeof value === 'object' &&
    value !== null &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    return (
      '{' +
      Object.entries(value)
        .map(([key, item]) => JSON.stringify(key) + ': ' + literal(item))
        .join(', ') +
      '}'
    );
  }
  throw new Error('Example props must be JSON-compatible literals');
}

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
      return key + '={' + literal(value) + '}';
    });
  const opening = '<' + component + (attributes.length ? ' ' + attributes.join(' ') : '');
  if (children === undefined) return opening + ' />';
  if (typeof children !== 'string') throw new Error('Example children must be text');
  return opening + '>{' + JSON.stringify(children) + '}</' + component + '>';
}

export function exampleSnippet(component: string, props: object): string {
  return 'import { ' + component + " } from './shared/ui';\n\n" + exampleJsx(component, props);
}

/** Append a placeholder callback prop for action-only specimens such as SummaryCard. */
export function callbackSnippet(component: string, props: object, callbackName: string): string {
  const jsx = exampleJsx(component, props).replace(' />', ` ${callbackName}={() => undefined} />`);
  return 'import { ' + component + " } from './shared/ui';\n\n" + jsx;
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
