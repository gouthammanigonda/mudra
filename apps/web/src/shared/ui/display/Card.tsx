import { useId, type ReactNode } from 'react';
import { DocumentIllustration, Icon } from '../Icon';
import { Typography } from '../Typography';

type CardProps = {
  title: string;
  headingAs?: 'h2' | 'h3' | 'h4';
  variant?: 'neutral' | 'emphasis';
  children: ReactNode;
};

/** Content card; actions inside retain their own semantics. */
export function Card({ title, headingAs = 'h2', variant = 'neutral', children }: CardProps) {
  const id = useId();
  if (!title.trim()) throw new Error('Card requires a visible title');
  return (
    <section className={`mudra-card mudra-card--${variant}`} aria-labelledby={id}>
      <Typography role="card-title" as={headingAs} id={id}>
        {title}
      </Typography>
      {children}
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

/** One action per card. The caller owns filtering and navigation. */
export function SummaryCard({
  label,
  value,
  emphasis = false,
  onSelect,
  disabled = false,
}: SummaryCardProps) {
  if (!label.trim() || !Number.isSafeInteger(value) || value < 0) {
    throw new Error('Summary requires a label and nonnegative integer count');
  }
  return (
    <button
      type="button"
      className={`mudra-summary-card${emphasis ? ' mudra-summary-card--emphasis' : ''}`}
      aria-label={`${label}: ${value} View documents`}
      disabled={disabled}
      onClick={onSelect}
    >
      <span className="mudra-summary-label">{label}</span>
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
    </button>
  );
}
