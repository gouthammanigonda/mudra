import type { SelectProps } from 'antd';

/** Source-owned configuration shared by existing control stories and the catalog. */
export const choiceOptions = [
  { value: 'signer', label: 'Signer' },
  { value: 'viewer', label: 'Viewer' },
  { value: 'unavailable', label: 'Unavailable', disabled: true },
];

export const initialDate = '2026-12-01';
export const initialColor = '#A34630';
export const sliderSettings = {
  radius: { initial: 8, min: 4, max: 16, step: 2 },
  fontSize: { initial: 14, min: 14, max: 18, step: 1 },
};

export const selectionSizes = [
  { label: 'small', value: 'small' },
  { label: 'medium', value: 'middle' },
  { label: 'large', value: 'large' },
] as const;

export const selectStates: readonly { id: string; props: SelectProps<string> }[] = [
  { id: 'selected', props: { defaultValue: 'signer' } },
  { id: 'empty', props: { placeholder: 'Choose a role' } },
  { id: 'searchable', props: { showSearch: true, placeholder: 'Search roles' } },
  { id: 'clearable', props: { allowClear: true, defaultValue: 'viewer' } },
  { id: 'error', props: { status: 'error' as const, 'aria-invalid': true } },
  { id: 'disabled', props: { disabled: true, defaultValue: 'signer' } },
  { id: 'loading', props: { loading: true, disabled: true } },
  { id: 'no-options', props: { placeholder: 'No roles available', options: [] } },
];

export const checkboxStates = [
  { id: 'unchecked', checked: false, mixed: false, disabled: false },
  { id: 'checked', checked: true, mixed: false, disabled: false },
  { id: 'mixed', checked: false, mixed: true, disabled: false },
  { id: 'disabled-unchecked', checked: false, mixed: false, disabled: true },
  { id: 'disabled-checked', checked: true, mixed: false, disabled: true },
  { id: 'disabled-mixed', checked: false, mixed: true, disabled: true },
];

export const radioStates = [
  { id: 'selected', value: 'signer', disabled: false },
  { id: 'unselected', value: '', disabled: false },
  { id: 'disabled', value: 'signer', disabled: true },
  { id: 'clearable', value: 'viewer', disabled: false },
];

export const switchSizes = [
  { label: 'small', value: 'small' },
  { label: 'medium', value: 'default' },
] as const;
export const switchStates = [
  { id: 'off', defaultChecked: false, disabled: false, loading: false },
  { id: 'on', defaultChecked: true, disabled: false, loading: false },
  { id: 'disabled-off', defaultChecked: false, disabled: true, loading: false },
  { id: 'disabled-on', defaultChecked: true, disabled: true, loading: false },
  { id: 'loading', defaultChecked: true, disabled: true, loading: true },
];

export const dateStates = [
  { id: 'selected', date: initialDate, disabled: false, error: false, allowClear: true },
  { id: 'empty', date: '', disabled: false, error: false, allowClear: true },
  { id: 'required', date: initialDate, disabled: false, error: false, allowClear: false },
  { id: 'error', date: '', disabled: false, error: true, allowClear: true },
  { id: 'disabled', date: initialDate, disabled: true, error: false, allowClear: false },
];

export const colorStates = [
  { id: 'valid', color: initialColor, draft: initialColor, disabled: false },
  { id: 'invalid-hex', color: initialColor, draft: '#ABC', disabled: false },
  { id: 'disabled', color: initialColor, draft: initialColor, disabled: true },
];
