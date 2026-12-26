import { Tag } from 'antd';
import { Icon, type IconName } from '../Icon';

export type StatusTone = 'neutral' | 'success' | 'warning' | 'error' | 'info';
type Props = {
  label: string;
  tone?: StatusTone;
  icon?: IconName;
};

const vendorColors = {
  neutral: 'default',
  success: 'success',
  warning: 'warning',
  error: 'error',
  info: 'processing',
} as const;

/** Passive status; live announcements belong to the changing workflow. */
export function StatusIndicator({ label, tone = 'neutral', icon }: Props) {
  if (!label.trim()) throw new Error('Status requires a visible label');
  return (
    <Tag
      className={`mudra-status mudra-status--${tone}`}
      color={vendorColors[tone]}
      variant="filled"
      icon={icon ? <Icon name={icon} size={16} /> : undefined}
      styles={{
        root: {
          maxWidth: '100%',
          whiteSpace: 'normal',
          overflowWrap: 'anywhere',
          marginInlineEnd: 0,
        },
      }}
    >
      {label}
    </Tag>
  );
}

export const statusExamples = (Object.keys(vendorColors) as StatusTone[]).flatMap((tone) =>
  ([undefined, 'check'] as const).map((icon) => ({
    id: tone + (icon ? '-icon' : ''),
    label: tone + (icon ? ' · icon' : ''),
    props: { label: tone, tone, ...(icon ? { icon } : {}) } satisfies Props,
  })),
);
