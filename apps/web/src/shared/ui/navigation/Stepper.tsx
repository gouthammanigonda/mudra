import { Icon } from '../Icon';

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

/** Workflow eligibility is explicitly supplied by the owner of the flow. */
export function Stepper({ label, steps, onStepChange }: Props) {
  if (
    !label.trim() ||
    steps.length === 0 ||
    steps.filter((step) => step.state === 'active').length !== 1 ||
    new Set(steps.map((step) => step.id)).size !== steps.length
  ) {
    throw new Error('Stepper requires unique steps and one current step');
  }

  return (
    <nav aria-label={label} className="mudra-stepper">
      <ol>
        {steps.map((step, index) => {
          const content = (
            <>
              <span className="mudra-step-number" aria-hidden="true">
                {step.state === 'completed' ? <Icon name="check" size={16} /> : index + 1}
              </span>
              <span>{step.label}</span>
              <span className="mudra-visually-hidden">, {descriptions[step.state]}</span>
              {step.state === 'error' && <span className="mudra-step-error">Needs attention</span>}
            </>
          );
          return (
            <li key={step.id} data-state={step.state}>
              {step.canVisit && onStepChange && step.state !== 'active' ? (
                <button type="button" onClick={() => onStepChange(step.id)}>
                  {content}
                </button>
              ) : (
                <span
                  className="mudra-step-label"
                  aria-current={step.state === 'active' ? 'step' : undefined}
                >
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
