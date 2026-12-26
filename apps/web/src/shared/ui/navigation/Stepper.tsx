import { Steps } from 'antd';

export type StepState = 'completed' | 'active' | 'upcoming' | 'error';
export type StepItem = {
  id: string;
  label: string;
  state: StepState;
  canVisit?: boolean;
};
type Props = {
  label: string;
  steps: readonly StepItem[];
  onStepChange?: (id: string) => void;
};

const descriptions: Record<StepState, string> = {
  completed: 'Completed',
  active: 'Current step',
  upcoming: 'Upcoming',
  error: 'Needs attention',
};

const statuses = {
  completed: 'finish',
  active: 'process',
  upcoming: 'wait',
  error: 'error',
} as const;

/** Domain composition: AntD renders progress; the feature decides eligibility. */
export function Stepper({ label, steps, onStepChange }: Props) {
  const current = steps.findIndex((step) => step.state === 'active');
  if (
    !label.trim() ||
    current < 0 ||
    steps.filter((step) => step.state === 'active').length !== 1 ||
    new Set(steps.map((step) => step.id)).size !== steps.length
  ) {
    throw new Error('Stepper requires unique steps and one current step');
  }

  return (
    <nav aria-label={label} className="mudra-stepper">
      <Steps
        current={current}
        items={steps.map((step) => ({
          key: step.id,
          status: statuses[step.state],
          title: (
            <span aria-current={step.state === 'active' ? 'step' : undefined}>
              {step.label}
              <span className="mudra-visually-hidden">, {descriptions[step.state]}</span>
            </span>
          ),
          ...(step.state === 'error' ? { content: descriptions.error } : {}),
          ...(step.canVisit && onStepChange && step.state !== 'active'
            ? { onClick: () => onStepChange(step.id) }
            : {}),
        }))}
      />
    </nav>
  );
}
