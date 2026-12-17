import type { ReactNode } from 'react';
import type { PreviewExample } from './PreviewGrid';
import { exampleJsx } from './exampleJsx';

/** Complex stateful examples copy the actual authored specimen, never a hand-maintained second implementation. */
export function sourceModuleExample<P extends object>(
  id: string,
  label: string,
  component: string,
  props: P,
  source: string,
  render: (props: P) => ReactNode,
): PreviewExample {
  const standalone = source
    .replaceAll("from '../index'", "from './shared/ui'")
    .replace(/from '\.\.\/([^']+)'/g, "from './shared/ui/$1'");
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
