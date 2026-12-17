import { Segmented, Tabs } from 'antd';
import { useState } from 'react';
import { Typography } from '../Typography';
import { namedTabBar } from '../navigation/namedTabBar';

export function TabExamples({ mode = 'both' }: { mode?: 'both' | 'tabs' | 'segmented' }) {
  const [tab, setTab] = useState('profile');
  const [filter, setFilter] = useState('all');
  return (
    <section className="mudra-specimen-panel">
          <Typography as="h2" role="section-title">
            CMP-13 Tabs and segmented control
          </Typography>
          {mode !== 'segmented' && (<Tabs
            renderTabBar={namedTabBar('Settings tabs')}
            destroyOnHidden
            activeKey={tab}
            onChange={setTab}
            items={[
              { key: 'profile', label: 'Profile', children: 'Profile details' },
              { key: 'appearance', label: 'Appearance', children: 'Appearance settings' },
              { key: 'unavailable', label: 'Unavailable tab', disabled: true, children: null },
            ]}
          />)}
          {mode !== 'tabs' && (<fieldset className="mudra-segment-group">
            <legend className="mudra-field-label">Document scope</legend>
            <Segmented<string>
              aria-label="Document scope"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'owned', label: 'Owned' },
                { value: 'received', label: 'Received' },
              ]}
            />
          </fieldset>)}
        </section>
  );
}
