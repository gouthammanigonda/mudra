import { Button as AntButton, ConfigProvider } from 'antd';
import { useId } from 'react';
import { Button, StatusIndicator, Typography } from '../ui';
import './signing-patterns.scss';

export type SigningField = {
  id: string;
  label: string;
  pageLabel: string;
  required: boolean;
  state: 'complete' | 'empty' | 'invalid';
};

type Props = {
  fields: readonly SigningField[];
  currentId: string | null;
  onSelect: (id: string) => void;
  onReview: () => void;
  onOpenFields?: () => void;
};

export function SigningNavigator({ fields, currentId, onSelect, onReview, onOpenFields }: Props) {
  const id = useId();
  const requiredFields = fields.filter((field) => field.required);
  const completedCount = requiredFields.filter((field) => field.state === 'complete').length;
  const currentIndex = fields.findIndex((field) => field.id === currentId);
  const previousField = currentIndex > 0 ? fields[currentIndex - 1] : undefined;
  const nextField = fields[currentIndex + 1];

  // Keep the caller's field order, including optional fields.
  const orderedRemaining = [
    ...fields.slice(currentIndex + 1),
    ...fields.slice(0, currentIndex + 1),
  ];
  const nextRequired = orderedRemaining.find(
    (field) => field.required && field.state !== 'complete',
  );

  return (
    <section className="mudra-signing-panel" aria-label="Signing field navigator">
      <Typography as="h3" role="card-title">
        Required fields
      </Typography>
      <p>
        {completedCount} of {requiredFields.length} completed
      </p>
      {requiredFields.length > 0 && (
        <progress
          aria-label="Required field progress"
          max={requiredFields.length}
          value={completedCount}
        />
      )}
      <ConfigProvider
        theme={{
          cssVar: { key: `mudra-signing-${id.replace(/[^a-zA-Z0-9_-]/g, '')}` },
          components: {
            Button: {
              defaultBg: 'var(--surface)',
              defaultColor: 'var(--text)',
              defaultBorderColor: 'var(--control-border)',
              colorFillTertiary: 'var(--accent-soft)',
            },
          },
        }}
      >
        <ul className="mudra-signing-list" role="list">
          {fields.map((field) => (
            <li key={field.id}>
              <AntButton
                className="mudra-signing-row"
                htmlType="button"
                color="default"
                variant={field.id === currentId ? 'filled' : 'outlined'}
                aria-current={field.id === currentId ? 'true' : undefined}
                onClick={() => onSelect(field.id)}
              >
                <span>
                  {field.label} · {field.pageLabel}
                </span>
                <StatusIndicator
                  label={
                    field.state === 'complete'
                      ? 'Done'
                      : field.state === 'invalid'
                        ? 'Invalid'
                        : field.required
                          ? 'Required'
                          : 'Optional'
                  }
                  tone={
                    field.state === 'complete'
                      ? 'success'
                      : field.state === 'invalid'
                        ? 'error'
                        : field.required
                          ? 'warning'
                          : 'neutral'
                  }
                />
              </AntButton>
            </li>
          ))}
        </ul>
      </ConfigProvider>
      <div className="mudra-signing-actions">
        <Button
          label="Previous"
          variant="secondary"
          disabled={!previousField}
          onClick={() => previousField && onSelect(previousField.id)}
        />
        <Button
          label="Next"
          variant="secondary"
          disabled={!nextField}
          onClick={() => nextField && onSelect(nextField.id)}
        />
        <Button
          label="Next required"
          disabled={!nextRequired}
          onClick={() => nextRequired && onSelect(nextRequired.id)}
        />
        <Button label="Review" variant="secondary" onClick={onReview} />
        {onOpenFields && <Button label="Your fields" variant="secondary" onClick={onOpenFields} />}
      </div>
    </section>
  );
}
