import { Button as AntButton, ConfigProvider } from 'antd';
import { useId } from 'react';
import { Icon, type IconName } from '../Icon';

export type NavigationItem = {
  id: string;
  label: string;
  href: string;
  icon: IconName;
};

type Props = {
  label: string;
  items: readonly NavigationItem[];
  activeId?: string;
  collapsed?: boolean;
  onNavigate?: (id: string) => void;
};

/** Use anchor-backed AntD controls so route navigation retains native link semantics. */
export function NavigationList({ label, items, activeId, collapsed = false, onNavigate }: Props) {
  const id = useId();
  if (!label.trim() || new Set(items.map((item) => item.id)).size !== items.length) {
    throw new Error('Navigation requires a label and unique item IDs');
  }
  return (
    <ConfigProvider
      theme={{
        cssVar: { key: `mudra-navigation-${id.replace(/[^a-zA-Z0-9_-]/g, '')}` },
        components: {
          Button: {
            defaultColor: 'var(--text)',
            textTextColor: 'var(--text)',
            colorFillTertiary: 'var(--accent-soft)',
          },
        },
      }}
    >
      <nav aria-label={label} className="mudra-navigation" data-collapsed={collapsed || undefined}>
        {items.map((item) => (
          <AntButton
            key={item.id}
            href={item.href}
            color="default"
            variant={activeId === item.id ? 'filled' : 'text'}
            onClick={() => onNavigate?.(item.id)}
            title={collapsed ? item.label : undefined}
            aria-current={activeId === item.id ? 'page' : undefined}
          >
            <Icon name={item.icon} />
            <span className={collapsed ? 'mudra-visually-hidden' : undefined}>{item.label}</span>
          </AntButton>
        ))}
      </nav>
    </ConfigProvider>
  );
}
