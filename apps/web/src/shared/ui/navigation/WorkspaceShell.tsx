import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../Button';
import { OverflowMenu, type OverflowAction } from '../overlays/Disclosure';
import { Sheet } from '../overlays/ScopedOverlay';
import { NavigationList, type NavigationItem } from './Navigation';
import { useWorkspaceViewport } from './viewport';

type Props = {
  name: string;
  initials: string;
  homeHref: string;
  items: readonly NavigationItem[];
  activeId: string;
  accountActions: readonly OverflowAction[];
  children: ReactNode;
};

function MobileNavigation({ items, activeId }: Pick<Props, 'items' | 'activeId'>) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        ref={trigger}
        variant="icon"
        icon="menu"
        label="Open navigation"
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
          label="Workspace"
          items={items}
          activeId={activeId}
          onNavigate={() => setOpen(false)}
        />
      </Sheet>
    </>
  );
}

/** Presentation only: authenticated identity, routes and actions are supplied by the feature. */
export function WorkspaceShell({
  name,
  initials,
  homeHref,
  items,
  activeId,
  accountActions,
  children,
}: Props) {
  const viewport = useWorkspaceViewport();
  const [override, setOverride] = useState<boolean | null>(null);
  const collapsed = override ?? viewport === 'tablet';
  const workspace = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const root = workspace.current;
    const element = header.current;
    if (!root || !element) return;
    const measure = () => {
      root.style.setProperty(
        '--workspace-header-height',
        element.getBoundingClientRect().height + 'px',
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="mudra-workspace" ref={workspace}>
      <header className="mudra-workspace-header" ref={header}>
        <div className="mudra-workspace-cluster">
          {viewport === 'mobile' && <MobileNavigation items={items} activeId={activeId} />}
          <a className="mudra-wordmark" href={homeHref} aria-label="Mudra">
            mudra<span>.</span>
          </a>
        </div>
        <div className="mudra-workspace-cluster">
          <span className="mudra-account-name">{name}</span>
          <OverflowMenu label="Account menu" avatarInitials={initials} actions={accountActions} />
        </div>
      </header>
      <div
        className="mudra-workspace-body"
        data-layout={viewport === 'mobile' ? 'mobile' : collapsed ? 'collapsed' : 'expanded'}
      >
        {viewport !== 'mobile' && (
          <aside className="mudra-workspace-sidebar">
            <div className="mudra-workspace-cluster">
              {!collapsed && <span className="mudra-workspace-eyebrow">Workspace</span>}
              <Button
                label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                icon="menu"
                variant="icon"
                aria-expanded={!collapsed}
                onClick={() => setOverride(!collapsed)}
              />
            </div>
            <NavigationList
              label="Workspace"
              items={items}
              activeId={activeId}
              collapsed={collapsed}
            />
            {!collapsed && (
              <div className="mudra-workspace-foot">
                <span>Personal workspace</span>
                <strong>Make it official.</strong>
              </div>
            )}
          </aside>
        )}
        <main className="mudra-workspace-main">{children}</main>
      </div>
    </div>
  );
}
