import { Skeleton } from 'antd';
import type { ReactNode } from 'react';
import { Button } from '../Button';
import { DocumentIllustration } from '../Icon';
import { Typography } from '../Typography';
import { Notice } from './Feedback';

type Action = { label: string; onSelect: () => void };

type StateProps = {
  kind: 'empty' | 'no-match' | 'error' | 'unavailable' | 'conflict';
  title: string;
  message: string;
  action?: Action;
};

/** Feature owns the permitted action and safe public-facing copy. */
export function ContentState({ kind, title, message, action }: StateProps) {
  if (kind === 'empty' || kind === 'no-match') {
    return (
      <section className="mudra-content-state" aria-label={title}>
        {kind === 'empty' && (
          <div className="mudra-empty-art">
            <DocumentIllustration />
          </div>
        )}
        <Typography as="h3" role="section-title">
          {title}
        </Typography>
        <Typography as="p" role="body">
          {message}
        </Typography>
        {action && <Button label={action.label} onClick={action.onSelect} />}
      </section>
    );
  }
  return (
    <section className="mudra-content-state mudra-content-state--notice" aria-label={title}>
      <Notice title={title} message={message} tone={kind === 'error' ? 'error' : 'warning'} />
      {action && <Button label={action.label} variant="secondary" onClick={action.onSelect} />}
    </section>
  );
}

export function LoadingState({
  label = 'Loading',
  children,
}: {
  label?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mudra-loading-state">
      <div role="status">{label}</div>
      <div aria-busy="true">
        {children}
        <div aria-hidden="true">
          <Skeleton active title={false} paragraph={{ rows: 3, width: ['100%', '70%', '85%'] }} />
        </div>
      </div>
    </div>
  );
}
