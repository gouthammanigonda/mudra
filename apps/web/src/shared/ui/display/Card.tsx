import { Button as AntButton, Card as AntCard, ConfigProvider } from 'antd';
import { useId, type ReactNode } from 'react';
import { DocumentIllustration, Icon } from '../Icon';
import { Typography } from '../Typography';

export const cardVariants = ['neutral', 'emphasis'] as const;
export type CardVariant = (typeof cardVariants)[number];

type CardProps = {
  title: string;
  headingAs?: 'h2' | 'h3' | 'h4';
  variant?: CardVariant;
  children: ReactNode;
};

/** AntD supplies the surface; the section preserves the named content region. */
export function Card({ title, headingAs = 'h2', variant = 'neutral', children }: CardProps) {
  const id = useId();
  if (!title.trim()) throw new Error('Card requires a visible title');
  return (
    <section aria-labelledby={id}>
      <AntCard
        className={`mudra-card mudra-card--${variant}`}
        classNames={{ body: 'mudra-card-content' }}
        style={{
          boxShadow: 'var(--shadow)',
          ...(variant === 'emphasis'
            ? { backgroundColor: 'var(--accent-soft)', borderRadius: 'var(--major-radius)' }
            : {}),
        }}
      >
        <Typography role="card-title" as={headingAs} id={id}>
          {title}
        </Typography>
        {children}
      </AntCard>
    </section>
  );
}

type SummaryCardProps = {
  label: string;
  value: number;
  emphasis?: boolean;
  onSelect: () => void;
  disabled?: boolean;
};

/** The entire summary is one AntD button, without nested interactive controls. */
export function SummaryCard({
  label,
  value,
  emphasis = false,
  onSelect,
  disabled = false,
}: SummaryCardProps) {
  const id = useId();
  if (!label.trim() || !Number.isSafeInteger(value) || value < 0) {
    throw new Error('Summary requires a label and nonnegative integer count');
  }
  return (
    <ConfigProvider
      theme={{
        cssVar: { key: `mudra-summary-${id.replace(/[^a-zA-Z0-9_-]/g, '')}` },
        components: {
          Button: {
            defaultBg: emphasis ? 'var(--accent-soft)' : 'var(--canvas)',
            defaultColor: 'var(--text)',
          },
        },
      }}
    >
      <AntButton
        htmlType="button"
        color="default"
        variant="outlined"
        className="mudra-summary-card"
        style={{ borderRadius: emphasis ? 'var(--major-radius)' : 'var(--card-radius)' }}
        disabled={disabled}
        onClick={onSelect}
      >
        <span className="mudra-summary-content">
          <Typography as="span" role="label">
            {label}
          </Typography>
          <Typography role="metric" as="span">
            {value}
          </Typography>
          {emphasis && (
            <span className="mudra-summary-art">
              <DocumentIllustration />
            </span>
          )}
          <span className="mudra-summary-action">
            View documents <Icon name="arrow" size={16} />
          </span>
        </span>
      </AntButton>
    </ConfigProvider>
  );
}

export const cardExamples = cardVariants.map((variant) => ({
  id: variant,
  label: variant,
  props: {
    title: 'Example document',
    variant,
    children: 'Synthetic document details.',
  } satisfies CardProps,
}));

export const summaryCardExamples: readonly {
  id: string;
  label: string;
  props: Omit<SummaryCardProps, 'onSelect'>;
  copyOnActivate: boolean;
}[] = [
  {
    id: 'summary-default',
    label: 'Summary · default',
    props: { label: 'Drafts', value: 12 },
    copyOnActivate: true,
  },
  {
    id: 'summary-emphasis',
    label: 'Summary · emphasis',
    props: { label: 'Action required', value: 2, emphasis: true },
    copyOnActivate: true,
  },
  {
    id: 'summary-disabled',
    label: 'Summary · disabled',
    props: { label: 'Archived', value: 0, disabled: true },
    copyOnActivate: false,
  },
];
