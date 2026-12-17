import { useState, type ReactNode } from 'react';
import { Button } from '../Button';

export type PreviewExample = {
  id: string;
  label: string;
  code: string;
  render: (copy: () => void) => ReactNode;
};

/** Clipboard behavior belongs to the developer preview, not production controls. */
export function PreviewGrid({
  name,
  examples,
  wide = false,
}: {
  name: string;
  examples: readonly PreviewExample[];
  wide?: boolean;
}) {
  const [result, setResult] = useState<{ message: string; code: string } | null>(null);

  async function copy(example: PreviewExample) {
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(example.code);
      setResult({ message: 'Copied ' + example.label, code: example.code });
    } catch {
      setResult({
        message: 'Clipboard unavailable. Select and copy the JSX below.',
        code: example.code,
      });
    }
  }

  return (
    <div className="mudra-source-preview" role="group" aria-label={name + ' examples'}>
      <p>Click an enabled action specimen or use Copy JSX. Import paths assume apps/web/src.</p>
      <p role="status" aria-label="Copy feedback">
        {result?.message ?? ''}
      </p>
      {result && <pre className="mudra-source-code">{result.code}</pre>}
      <div className={wide ? "mudra-source-grid mudra-source-grid--wide" : "mudra-source-grid"}>
        {examples.map((example) => (
          <div
            key={example.id}
            className="mudra-source-example"
            role="group"
            aria-label={example.label}
          >
            <strong>{example.label}</strong>
            <div className="mudra-source-control">{example.render(() => void copy(example))}</div>
            <Button
              label={'Copy JSX: ' + example.label}
              size="small"
              variant="tertiary"
              onClick={() => void copy(example)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
