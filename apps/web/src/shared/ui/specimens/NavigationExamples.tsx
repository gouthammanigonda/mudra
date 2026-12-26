import { useRef, useState } from 'react';
import { Button, NavigationList, Sheet, Typography, type NavigationItem } from '../index';

export const workspaceNavigationItems: readonly NavigationItem[] = [
  { id: 'dashboard', label: 'Dashboard', href: '#dashboard', icon: 'grid' },
  { id: 'documents', label: 'Documents', href: '#documents', icon: 'file' },
  { id: 'settings', label: 'Settings', href: '#settings', icon: 'settings' },
];

export function NavigationExamples({
  variant = 'expanded',
}: {
  variant?: 'expanded' | 'collapsed' | 'drawer';
}) {
  const [collapsed, setCollapsed] = useState(variant === 'collapsed');
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  if (variant === 'drawer') {
    return (
      <>
        <Button
          ref={trigger}
          label="Open navigation"
          icon="menu"
          variant="icon"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        />
        <Sheet
          title="Workspace navigation"
          placement="left"
          open={open}
          onClose={() => setOpen(false)}
          onClosed={() => trigger.current?.focus()}
        >
          <NavigationList
            label="Drawer workspace"
            items={workspaceNavigationItems}
            activeId="documents"
            onNavigate={() => setOpen(false)}
          />
        </Sheet>
      </>
    );
  }

  return (
    <section className="mudra-specimen-panel">
      <Typography as="h2" role="section-title">
        CMP-14 Navigation list
      </Typography>
      <Button
        label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        variant="secondary"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed((value) => !value)}
      />
      <NavigationList
        label={variant === 'collapsed' ? 'Collapsed workspace' : 'Workspace'}
        collapsed={collapsed}
        activeId="documents"
        items={workspaceNavigationItems}
      />
    </section>
  );
}
