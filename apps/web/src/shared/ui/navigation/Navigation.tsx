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

/** Native link semantics; route matching and shell ownership stay with the application. */
export function NavigationList({ label, items, activeId, collapsed = false, onNavigate }: Props) {
  if (!label.trim() || new Set(items.map((item) => item.id)).size !== items.length) {
    throw new Error('Navigation requires a label and unique item IDs');
  }
  return (
    <nav aria-label={label} className="mudra-navigation" data-collapsed={collapsed || undefined}>
      {items.map((item) => (
        <a
          key={item.id}
          href={item.href}
          onClick={() => onNavigate?.(item.id)}
          title={collapsed ? item.label : undefined}
          aria-current={activeId === item.id ? 'page' : undefined}
        >
          <Icon name={item.icon} />
          <span className={collapsed ? 'mudra-visually-hidden' : undefined}>{item.label}</span>
        </a>
      ))}
    </nav>
  );
}
