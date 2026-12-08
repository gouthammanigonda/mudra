// Approved outline artwork transcribed from design-reference/design-system.html.
const paths = {
  file: 'M6 3h8l4 4v14H6z M14 3v5h5 M9 12h6 M9 16h6',
  check: 'M4 12l5 5L20 6',
  plus: 'M12 4v16M4 12h16',
  search: 'M15 15l5 5 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6',
  pen: 'M4 20l4-1L20 7l-4-4L4 15z M13 6l5 5',
  close: 'M5 5l14 14M19 5L5 19',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  clock: 'M12 6v6l4 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  settings:
    'M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5.6 5.6l2 2 M16.4 16.4l2 2 M16.4 7.6l2-2 M5.6 18.4l2-2 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  menu: 'M3 6h18M3 12h18M3 18h18',
  external: 'M13 4h7v7 M20 4l-9 9 M10 4H4v16h16v-6',
} as const;

export type IconName = keyof typeof paths;
export type IconSize = 16 | 20 | 24;

type Props = {
  name: IconName;
  size?: IconSize;
  label?: string;
};

export function Icon({ name, size = 20, label }: Props) {
  if (label !== undefined && !label.trim()) throw new Error('Icon label cannot be empty');

  return (
    <svg
      className="mudra-icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function DocumentIllustration() {
  return (
    <svg viewBox="0 0 120 110" aria-hidden="true" focusable="false" className="mudra-document-art">
      <rect
        x="30"
        y="12"
        width="65"
        height="85"
        rx="6"
        fill="var(--primary)"
        transform="rotate(12 60 55)"
      />
      <rect
        x="13"
        y="9"
        width="66"
        height="86"
        rx="6"
        fill="var(--surface)"
        stroke="var(--control-border)"
        transform="rotate(-10 45 52)"
      />
      <path d="M23 26h42M23 35h34M23 44h39" stroke="var(--muted)" opacity=".6" />
      <path
        d="M19 75q12-35 18-5t15-3q8-12 10 4t24-5"
        fill="none"
        stroke="var(--primary)"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
