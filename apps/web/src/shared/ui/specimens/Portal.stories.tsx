import type { Meta, StoryObj } from '@storybook/react-vite';
import { Modal, Select } from 'antd';
import { useState } from 'react';
import { ThemeScope, useThemeScope } from '../../theme/ThemeScope';
import { labelSelectPopup } from '../fields/labelSelectPopup';
import { Button, Typography } from '../index';

// A vendor feasibility specimen only; not the future Mudra Select/Dialog wrappers.
function PreviewControls() {
  const { portalHost } = useThemeScope();
  const [open, setOpen] = useState(false);
  return (
    <div className="mudra-specimens">
      <Typography as="h2" role="section-title">
        Dark preview
      </Typography>
      <Select
        aria-label="Preview selection"
        popupRender={labelSelectPopup('Preview selection')}
        virtual={false}
        options={[{ label: 'Sample choice', value: 'sample' }]}
      />
      <Button label="Open preview dialog" onClick={() => setOpen(true)} />
      <Modal
        title="Preview dialog"
        open={open}
        footer={null}
        onCancel={() => setOpen(false)}
        getContainer={() => portalHost}
      >
        Synthetic content
      </Modal>
    </div>
  );
}

function PortalSpecimen() {
  return (
    <ThemeScope mode="public" selection={{ kind: 'preset', preset: 'Dark' }}>
      <main className="mudra-specimens">
        <Typography as="h1" role="page-title">
          Light application
        </Typography>
        <ThemeScope mode="preview" selection={{ kind: 'preset', preset: 'Dark' }}>
          <PreviewControls />
        </ThemeScope>
        <Button label="Outer action" />
      </main>
    </ThemeScope>
  );
}

const meta = {
  title: 'Core/Portal isolation',
  component: PortalSpecimen,
} satisfies Meta<typeof PortalSpecimen>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Nested: Story = {};
