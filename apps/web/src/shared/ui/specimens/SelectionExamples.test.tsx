import { expect, test } from 'vitest';
import { getSelectionExamples } from './SelectionExamples';
import {
  selectionSizes,
  selectStates,
  dateStates,
  switchSizes,
  switchStates,
} from './selectionConfig';

test('selection examples cover each family and its supported size and state combinations', () => {
  const examples = getSelectionExamples();
  expect(Object.keys(examples)).toEqual([
    'CMP-07',
    'CMP-08',
    'CMP-09',
    'CMP-10',
    'CMP-11',
    'CMP-12',
  ]);
  expect(examples['CMP-07']).toHaveLength(selectionSizes.length * selectStates.length);
  expect(examples['CMP-08']).toHaveLength(6);
  expect(examples['CMP-09']).toHaveLength(4);
  expect(examples['CMP-10']).toHaveLength(switchSizes.length * switchStates.length);
  expect(examples['CMP-11']).toHaveLength(selectionSizes.length * dateStates.length);
  expect(examples['CMP-12']).toHaveLength(7);
  for (const family of Object.values(examples)) {
    expect(new Set(family.map(({ id }) => id)).size).toBe(family.length);
    expect(family.every(({ code }) => code.includes("from 'antd'"))).toBe(true);
  }
});

test('copied snippets preserve actual vendor options, mixed state, dates and last valid color', () => {
  const examples = getSelectionExamples();
  expect(examples['CMP-07']!.find(({ id }) => id === 'medium-searchable')!.code).toContain(
    'size="middle"',
  );
  expect(examples['CMP-07']![0]!.code).toContain(
    'popupRender={labelSelectPopup("Recipient role")}',
  );
  expect(examples['CMP-08']!.find(({ id }) => id === 'mixed')!.code).toContain('useState(true)');
  expect(examples['CMP-11']![0]!.code).toContain('dayjs("2026-12-01")');
  expect(examples['CMP-12']!.find(({ id }) => id === 'color-invalid-hex')!.code).toContain(
    'if (isOpaqueHex(next)) setColor(next)',
  );
});
