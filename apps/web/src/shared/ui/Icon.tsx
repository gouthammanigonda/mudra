// Approved outline artwork transcribed from design-reference/design-system.html.
const paths = {
  mail: 'M3 5h18v14H3z M3 6l9 7 9-7',
  file: 'M6 3h8l4 4v14H6z M14 3v5h5 M9 12h6 M9 16h6',
  check: 'M4 12l5 5L20 6',
  plus: 'M12 4v16M4 12h16',
  minus: 'M4 12h16',
  search: 'M15 15l5 5 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  chevron: 'M9 6l6 6-6 6',
  chevronLeft: 'M15 6l-6 6 6 6',
  warning: 'M12 3 2 21h20L12 3z M12 9v5 M12 17h.01',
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
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
} as const;

export type IconName = keyof typeof paths | 'google';
export type IconSize = 16 | 20 | 24;

type Props = {
  name: IconName;
  size?: IconSize;
  label?: string;
};

export function Icon({ name, size = 20, label }: Props) {
  if (label !== undefined && !label.trim()) throw new Error('Icon label cannot be empty');

  if (name === 'google') {
    return (
      <svg
        className="mudra-icon"
        viewBox="0 0 48 48"
        width={size}
        height={size}
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
        focusable="false"
      >
        <path
          d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.9 6-15z"
          fill="#4285F4"
        />
        <path
          d="M24 44c5.5 0 10.1-1.8 13.5-4.5l-6.7-5.1c-1.8 1.2-4.1 1.9-6.8 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44z"
          fill="#34A853"
        />
        <path d="M12.6 27.9a12 12 0 0 1 0-7.8v-5.3H5.8a20 20 0 0 0 0 18.4z" fill="#FBBC05" />
        <path
          d="M24 11.7c3 0 5.6 1 7.7 3l5.8-5.8A19.2 19.2 0 0 0 24 4 20 20 0 0 0 5.8 14.8l6.8 5.3c1.6-4.8 6.1-8.4 11.4-8.4z"
          fill="#EA4335"
        />
      </svg>
    );
  }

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

export function DocumentIllustration({
  variant = 'system',
}: {
  variant?: 'system' | 'workspace';
} = {}) {
  if (variant === 'workspace') {
    return (
      <svg
        viewBox="0 0 160 150"
        aria-hidden="true"
        focusable="false"
        className="mudra-document-art"
      >
        <circle cx="90" cy="75" r="62" fill="var(--primary)" opacity=".14" />
        <rect
          x="47"
          y="20"
          width="83"
          height="113"
          rx="8"
          fill="var(--primary)"
          transform="rotate(13 90 75)"
        />
        <g transform="rotate(-11 66 75)">
          <rect
            x="19"
            y="12"
            width="89"
            height="119"
            rx="8"
            fill="var(--surface)"
            stroke="var(--text)"
          />
          <path
            d="M32 37h62M32 47h54M32 57h37M32 76h62"
            stroke="var(--muted)"
            opacity=".65"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M27 107q13-38 20-7t17-6q8-17 13 4t22-9"
            fill="none"
            stroke="var(--primary)"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
        <path
          d="M137 12v18m-9-9h18"
          stroke="var(--primary)"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
    );
  }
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

export const iconNames = [...(Object.keys(paths) as (keyof typeof paths)[]), 'google'] as const;
export const iconSizes = [16, 20, 24] as const;
export const iconExamples = iconNames.flatMap((name) =>
  iconSizes.map((size) => ({
    id: name + '-' + size,
    label: name + ' · ' + size,
    props: { name, size, label: name } satisfies Props,
  })),
);
