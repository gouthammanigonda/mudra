import { expect, test } from 'vitest';
import { buttonExamples, buttonSizes, buttonStates, buttonVariants } from '../Button';
import { typographyExamples, typographyRoles, typographySizes } from '../Typography';
import { textInputExamples, inputKinds } from '../fields/TextInput';
import { textareaExamples } from '../fields/Textarea';
import { fieldExampleStates, fieldSizes } from '../fields/Field';
import { controlledSnippet, exampleJsx, exampleSnippet } from './exampleJsx';

test('button examples cover every supported size, variant and state including icons', () => {
  expect(buttonExamples).toHaveLength(81);
  expect(new Set(buttonExamples.map(({ id }) => id)).size).toBe(buttonExamples.length);
  for (const variant of Object.keys(buttonVariants)) {
    for (const size of buttonSizes) {
      for (const state of buttonStates) {
        expect(
          buttonExamples.some(({ id }) => id.startsWith([variant, size, state].join('-'))),
        ).toBe(true);
      }
    }
  }
  const example = buttonExamples.find(({ id }) => id === 'icon-large-pending-more')!;
  expect(example.copyOnActivate).toBe(false);
  expect(exampleSnippet('Button', example.props)).toContain(
    '<Button label="More actions" size="large" variant="icon" icon="more" pendingLabel="Working…" />',
  );
});

test('typography examples preserve every role and approved compact size', () => {
  expect(typographyExamples.map(({ id }) => id)).toEqual([...typographyRoles]);
  expect(new Set(typographyExamples.map(({ props }) => props.size))).toEqual(
    new Set(Object.keys(typographySizes)),
  );
  expect(
    exampleSnippet('Typography', typographyExamples.find(({ id }) => id === 'hero')!.props),
  ).toContain('size="3xl"');
});

test('controlled examples cover field sizes, kinds and states without copying edited values', () => {
  expect(textInputExamples).toHaveLength(
    inputKinds.length * fieldSizes.length * fieldExampleStates.length,
  );
  expect(textareaExamples).toHaveLength(fieldSizes.length * fieldExampleStates.length);
  const example = textInputExamples.find(({ id }) => id === 'text-small-default')!;
  const code = controlledSnippet('TextInput', example.props);
  expect(code).toContain('useState("Example agreement")');
  expect(code).toContain('value={value} onValueChange={setValue}');
  expect(code).toContain('size="small"');
});

test('JSX serializer safely escapes text and rejects unsupported props', () => {
  expect(exampleJsx('Button', { label: 'A "quote" & B', disabled: true })).toBe(
    '<Button label={"A \\"quote\\" & B"} disabled />',
  );
  expect(exampleJsx('Typography', { children: '<sample>' })).toBe(
    '<Typography>{"<sample>"}</Typography>',
  );
  expect(() => exampleJsx('Button', { onClick: () => undefined })).toThrow();
});
