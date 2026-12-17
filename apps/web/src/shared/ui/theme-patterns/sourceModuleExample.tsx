import type { ReactNode } from 'react';
import type { PreviewExample } from './PreviewGrid';
import { exampleJsx } from './exampleJsx';

/** Resolve specimen-relative imports to paths relative to apps/web/src. */
export function normalizeSpecimenSource(source: string, sourcePath: string): string {
  return source.replace(
    /(from\s+|import\s+)(['"])(\.{1,2}\/[^'"]+)\2/g,
    (_match, prefix: string, quote: string, relative: string) => {
      const parts = sourcePath.split('/').slice(0, -1);
      for (const segment of relative.split('/')) {
        if (segment === '.') continue;
        if (segment === '..') {
          if (!parts.length) throw new Error('Specimen import escapes source root');
          parts.pop();
        } else {
          parts.push(segment);
        }
      }
      if (parts[parts.length - 1] === 'index') parts.pop();
      return prefix + quote + './' + parts.join('/') + quote;
    },
  );
}

/** Complex stateful examples copy the actual authored specimen, never a hand-maintained second implementation. */
export function sourceModuleExample<P extends object>(
  id: string,
  label: string,
  component: string,
  props: P,
  source: string,
  render: (props: P) => ReactNode,
  sourcePath = 'shared/ui/specimens/Example.tsx',
): PreviewExample {
  const standalone = normalizeSpecimenSource(source, sourcePath);
  return {
    id,
    label,
    code:
      "import './shared/ui/specimens/specimens.scss';\n" +
      standalone.trim() +
      '\n\nexport function Example() {\n  return ' +
      exampleJsx(component, props) +
      ';\n}\n',
    render: () => render(props),
  };
}
