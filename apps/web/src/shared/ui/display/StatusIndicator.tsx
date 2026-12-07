import { Icon, type IconName } from '../Icon';

export type StatusTone = 'neutral' | 'success' | 'warning' | 'error' | 'info';

type Props = {
  label: string;
  tone?: StatusTone;
  icon?: IconName;
};

/** A passive, visible status. Live announcements belong to the changing workflow. */
export function StatusIndicator({ label, tone = 'neutral', icon }: Props) {
  if (!label.trim()) throw new Error('Status requires a visible label');
  return (
    <span className={`mudra-status mudra-status--${tone}`}>
      {icon && <Icon name={icon} size={16} />}
      <span>{label}</span>
    </span>
  );
}
