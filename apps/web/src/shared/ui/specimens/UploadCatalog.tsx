import { UploadExamples } from './UploadExamples';
import source from './UploadExamples.tsx?raw';
import { PreviewGrid } from '../theme-patterns/PreviewGrid';
import { sourceModuleExample } from '../theme-patterns/sourceModuleExample';

export function getUploadExamples() {
  return (['selection', 'states', 'additional'] as const).map((variant) =>
    sourceModuleExample(
      variant,
      variant === 'selection'
        ? 'File selection'
        : variant === 'states'
          ? 'Transfer and reorder'
          : 'Additional transfer states',
      'UploadExamples',
      { variant },
      source,
      (props) => <UploadExamples {...props} />,
    ),
  );
}

export function getUploadSpecimens() {
  return {
    'CMP-24': (
      <PreviewGrid
        key="CMP-24"
        name="Upload item and dropzone"
        examples={getUploadExamples()}
        wide
      />
    ),
  };
}
