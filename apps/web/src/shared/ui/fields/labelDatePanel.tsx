import type { ReactNode } from 'react';

/** Preserve the visible month/year in the name of AntD calendar header controls. */
export function labelDatePanel(panel: ReactNode) {
  return (
    <div
      className="mudra-date-panel"
      ref={(host) => {
        if (!host) return;
        const labelHeaders = () => {
          for (const button of host.querySelectorAll<HTMLButtonElement>(
            'button.ant-picker-month-btn, button.ant-picker-year-btn',
          )) {
            const text = button.textContent?.trim();
            if (!text) continue;
            const action = button.classList.contains('ant-picker-month-btn')
              ? 'Choose a month'
              : 'Choose a year';
            const label = text + ' — ' + action;
            if (button.getAttribute('aria-label') !== label) {
              button.setAttribute('aria-label', label);
            }
          }
        };
        labelHeaders();
        const observer = new MutationObserver(labelHeaders);
        observer.observe(host, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['aria-label'],
        });
        return () => observer.disconnect();
      }}
    >
      {panel}
    </div>
  );
}
