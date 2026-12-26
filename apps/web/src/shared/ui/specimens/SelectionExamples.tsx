import {
  Button,
  Checkbox,
  ColorPicker,
  DatePicker,
  Flex,
  Radio,
  Select,
  Slider,
  Switch,
} from 'antd';
import dayjs from 'dayjs';
import { labelDatePanel } from '../fields/labelDatePanel';
import { useState, type ReactNode } from 'react';
import { TextInput } from '../fields/TextInput';
import { isOpaqueHex } from '../fields/themeControlValues';
import { labelSelectPopup } from '../fields/labelSelectPopup';
import { PreviewGrid, type PreviewExample } from '../theme-patterns/PreviewGrid';
import { exampleJsx } from '../theme-patterns/exampleJsx';
import {
  choiceOptions,
  checkboxStates,
  colorStates,
  dateStates,
  radioStates,
  selectionSizes,
  selectStates,
  sliderSettings,
  switchSizes,
  switchStates,
} from './selectionConfig';

function vendorImport(component: string) {
  return 'import { ' + component.split('.')[0] + " } from 'antd';";
}

function addExpressions(jsx: string, expressions: string) {
  return jsx.replace(' />', ' ' + expressions + ' />');
}

function jsxSnippet(component: string, props: object, expressions = '', imports = '') {
  const jsx = exampleJsx(component, props);
  return (
    vendorImport(component) +
    '\n' +
    imports +
    '\n' +
    (expressions ? addExpressions(jsx, expressions) : jsx)
  );
}

function statefulSnippet(imports: string, setup: string, jsx: string) {
  return (
    "import { useState } from 'react';\n" +
    imports +
    '\n\nexport function Example() {\n' +
    setup +
    '\n  return (\n' +
    jsx +
    '\n  );\n}'
  );
}

function CheckboxExample({ state }: { state: (typeof checkboxStates)[number] }) {
  const [checked, setChecked] = useState(state.checked);
  const [mixed, setMixed] = useState(state.mixed);
  return (
    <Checkbox
      className="mudra-choice"
      checked={checked}
      indeterminate={mixed}
      aria-checked={mixed ? 'mixed' : checked}
      disabled={state.disabled}
      onChange={(event) => {
        setChecked(event.target.checked);
        setMixed(false);
      }}
    >
      Required field
    </Checkbox>
  );
}

function RadioExample({ state }: { state: (typeof radioStates)[number] }) {
  const [value, setValue] = useState(state.value);
  return (
    <fieldset className="mudra-radio-group">
      <legend className="mudra-field-label">Role preference</legend>
      <Radio.Group
        aria-label="Role preference"
        orientation="vertical"
        options={choiceOptions}
        value={value}
        disabled={state.disabled}
        onChange={(event) => setValue(event.target.value as string)}
      />
      {state.id === 'clearable' && (
        <Button disabled={value === ''} onClick={() => setValue('')}>
          Clear selection
        </Button>
      )}
    </fieldset>
  );
}

function ColorExample({ state }: { state: (typeof colorStates)[number] }) {
  const [color, setColor] = useState(state.color);
  const [draft, setDraft] = useState(state.draft);
  function updateColor(next: string) {
    setDraft(next);
    if (isOpaqueHex(next)) setColor(next);
  }
  return (
    <div className="mudra-color-pair">
      <ColorPicker
        value={color}
        format="hex"
        disabledAlpha
        disabled={state.disabled}
        onChange={(next) => updateColor(next.toHexString())}
      >
        <Button disabled={state.disabled} aria-label={'Primary color ' + color.toLowerCase()}>
          {color.toLowerCase()}
        </Button>
      </ColorPicker>
      <TextInput
        label="Primary color hex"
        kind="hex"
        value={draft}
        disabled={state.disabled}
        onValueChange={updateColor}
        error={isOpaqueHex(draft) ? undefined : 'Enter a six-digit hex color.'}
        hint="Use #RRGGBB."
      />
    </div>
  );
}

export function getSelectionExamples(): Record<string, readonly PreviewExample[]> {
  const selects = selectionSizes.flatMap((size) =>
    selectStates.map((state) => {
      const label = size.label + ' · ' + state.id;
      const props = {
        'aria-label': 'Recipient role',
        className: 'mudra-field-control mudra-antd-field',
        virtual: false,
        size: size.value,
        options: choiceOptions,
        ...state.props,
      };
      return {
        id: size.label + '-' + state.id,
        label,
        code: jsxSnippet(
          'Select',
          props,
          'popupRender={labelSelectPopup("Recipient role")}',
          "import { labelSelectPopup } from './shared/ui/fields/labelSelectPopup';",
        ),
        render: () => (
          <Select<string> {...props} popupRender={labelSelectPopup('Recipient role')} />
        ),
      };
    }),
  );
  const checks = checkboxStates.map((state) => ({
    id: state.id,
    label: state.id,
    code: statefulSnippet(
      vendorImport('Checkbox'),
      '  const [checked, setChecked] = useState(' +
        state.checked +
        ');\n  const [mixed, setMixed] = useState(' +
        state.mixed +
        ');',
      '<Checkbox className="mudra-choice" disabled={' +
        state.disabled +
        '} checked={checked} indeterminate={mixed} aria-checked={mixed ? "mixed" : checked} onChange={(event) => { setChecked(event.target.checked); setMixed(false); }}>Required field</Checkbox>',
    ),
    render: () => <CheckboxExample state={state} />,
  }));
  const radios = radioStates.map((state) => ({
    id: state.id,
    label: state.id,
    code: statefulSnippet(
      "import { Button, Radio } from 'antd';",
      '  const [value, setValue] = useState(' + JSON.stringify(state.value) + ');',
      '<fieldset className="mudra-radio-group"><legend className="mudra-field-label">Role preference</legend>' +
        addExpressions(
          exampleJsx('Radio.Group', {
            'aria-label': 'Role preference',
            orientation: 'vertical',
            options: choiceOptions,
            disabled: state.disabled,
          }),
          'value={value} onChange={(event) => setValue(event.target.value as string)}',
        ) +
        (state.id === 'clearable'
          ? '<Button disabled={value === ""} onClick={() => setValue("")}>Clear selection</Button>'
          : '') +
        '</fieldset>',
    ),
    render: () => <RadioExample state={state} />,
  }));
  const switches = switchSizes.flatMap((size) =>
    switchStates.map(({ id, ...state }) => {
      const props = { ...state, 'aria-label': 'Show hints', size: size.value };
      return {
        id: size.label + '-' + id,
        label: size.label + ' · ' + id,
        code: jsxSnippet('Switch', props),
        render: () => (
          <Flex gap={8} align="center">
            <Switch {...props} />
            <span>Show hints</span>
          </Flex>
        ),
      };
    }),
  );
  const dates = selectionSizes.flatMap((size) =>
    dateStates.map((state) => {
      const props = {
        'aria-label': 'Signing date',
        className: 'mudra-field-control mudra-antd-field',
        size: size.value,
        format: 'DD/MM/YYYY',
        allowClear: state.allowClear,
        disabled: state.disabled,
        'aria-required': state.id === 'required',
        'aria-invalid': state.error,
        status: state.error ? ('error' as const) : ('' as const),
      };
      return {
        id: size.label + '-' + state.id,
        label: size.label + ' · ' + state.id,
        code: jsxSnippet(
          'DatePicker',
          props,
          'defaultValue={' +
            (state.date ? 'dayjs(' + JSON.stringify(state.date) + ')' : 'null') +
            '} panelRender={labelDatePanel}',
          "import dayjs from 'dayjs';\nimport { labelDatePanel } from './shared/ui/fields/labelDatePanel';",
        ),
        render: () => (
          <DatePicker
            {...props}
            panelRender={labelDatePanel}
            defaultValue={state.date ? dayjs(state.date) : null}
          />
        ),
      };
    }),
  );
  const sliders = Object.entries(sliderSettings).flatMap(([id, { initial, ...bounds }]) =>
    [false, true].map((disabled) => {
      const name = id === 'radius' ? 'Radius' : 'Font size';
      const props = {
        ...bounds,
        defaultValue: initial,
        disabled,
        ariaLabelForHandle: name,
        style: { width: '100%' },
      };
      return {
        id: id + (disabled ? '-disabled' : ''),
        label: name + (disabled ? ' · disabled' : ''),
        code: jsxSnippet(
          'Slider',
          props,
          'ariaValueTextFormatterForHandle={(value) => value + " px"}',
        ),
        render: () => (
          <Slider {...props} ariaValueTextFormatterForHandle={(value) => value + ' px'} />
        ),
      };
    }),
  );
  const colors = colorStates.map((state) => ({
    id: 'color-' + state.id,
    label: 'Color · ' + state.id,
    code: statefulSnippet(
      "import { Button, ColorPicker } from 'antd';\nimport { TextInput } from './shared/ui';\nimport { isOpaqueHex } from './shared/ui/fields/themeControlValues';",
      '  const [color, setColor] = useState(' +
        JSON.stringify(state.color) +
        ');\n  const [draft, setDraft] = useState(' +
        JSON.stringify(state.draft) +
        ');\n  function updateColor(next: string) { setDraft(next); if (isOpaqueHex(next)) setColor(next); }',
      '<div className="mudra-color-pair"><ColorPicker value={color} format="hex" disabledAlpha disabled={' +
        state.disabled +
        '} onChange={(next) => updateColor(next.toHexString())}><Button disabled={' +
        state.disabled +
        '} aria-label={"Primary color " + color.toLowerCase()}>{color.toLowerCase()}</Button></ColorPicker><TextInput label="Primary color hex" kind="hex" value={draft} disabled={' +
        state.disabled +
        '} onValueChange={updateColor} error={isOpaqueHex(draft) ? undefined : "Enter a six-digit hex color."} hint="Use #RRGGBB." /></div>',
    ),
    render: () => <ColorExample state={state} />,
  }));
  return {
    'CMP-07': selects,
    'CMP-08': checks,
    'CMP-09': radios,
    'CMP-10': switches,
    'CMP-11': dates,
    'CMP-12': [...sliders, ...colors],
  };
}

const familyNames = {
  'CMP-07': 'Select',
  'CMP-08': 'Checkbox',
  'CMP-09': 'Radio group',
  'CMP-10': 'Switch',
  'CMP-11': 'Date control',
  'CMP-12': 'Slider and color picker',
} as const;

export function getSelectionSpecimens(): Record<string, ReactNode> {
  return Object.fromEntries(
    Object.entries(getSelectionExamples()).map(([id, examples]) => {
      const name = familyNames[id as keyof typeof familyNames];
      return [id, <PreviewGrid key={id} name={name} examples={examples} />];
    }),
  );
}
