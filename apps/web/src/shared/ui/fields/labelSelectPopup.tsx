import type { ReactElement } from 'react';

/** AntD names the combobox but its nonvirtual popup listbox needs its own name. */
export function labelSelectPopup(label: string) {
  return (menu: ReactElement) => (
    <div
      ref={(host) => {
        if (!host) return;
        const labelListbox = () => {
          for (const listbox of host.querySelectorAll('[role="listbox"]')) {
            if (!listbox.getAttribute('aria-labelledby')) {
              listbox.setAttribute('aria-label', label);
            }
          }
        };
        labelListbox();
        // The vendor may mount or replace the option list after the popup commits.
        const observer = new MutationObserver(labelListbox);
        observer.observe(host, { childList: true, subtree: true });
        return () => observer.disconnect();
      }}
    >
      {menu}
    </div>
  );
}
