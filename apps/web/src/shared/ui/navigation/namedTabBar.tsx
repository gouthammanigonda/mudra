import type { TabsProps } from 'antd';

/** Keep Mudra's named, automatically activated tablists using the vendor tab bar. */
export function namedTabBar(label: string): NonNullable<TabsProps['renderTabBar']> {
  return (props, DefaultTabBar) => (
    <div
      ref={(host) => {
        host?.querySelector('[role="tablist"]')?.setAttribute('aria-label', label);
      }}
      onFocusCapture={(event) => {
        const tab = event.target;
        if (
          tab instanceof HTMLElement &&
          tab.getAttribute('role') === 'tab' &&
          tab.getAttribute('aria-disabled') !== 'true' &&
          tab.getAttribute('aria-selected') !== 'true'
        ) {
          // AntD moves focus with arrows; Mudra also activates the focused local panel.
          tab.click();
        }
      }}
    >
      <DefaultTabBar {...props} />
    </div>
  );
}
