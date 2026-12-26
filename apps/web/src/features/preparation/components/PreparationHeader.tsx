import { Button, Stepper, type StepItem } from '../../../shared/ui';
import './upload-screen.scss';

export function PreparationHeader({
  step,
  selfOnly = false,
  locked = false,
  onBackToStep,
  onSaveExit,
}: {
  step: 1 | 2 | 3 | 4;
  selfOnly?: boolean;
  locked?: boolean;
  onBackToStep?: (step: 1 | 2 | 3) => void;
  onSaveExit: () => void;
}) {
  const labels = ['Upload', 'Recipients', 'Prepare', selfOnly ? 'Sign' : 'Send'];
  const steps: StepItem[] = labels.map((label, index) => ({
    id: String(index + 1),
    label,
    state: index + 1 === step ? 'active' : index + 1 < step ? 'completed' : 'upcoming',
    canVisit: !locked && Boolean(onBackToStep) && index + 1 < step,
  }));
  return (
    <header className="mudra-preparation-header">
      <div className="mudra-preparation-brand">
        <span className="mudra-preparation-wordmark">
          mudra<span>.</span>
        </span>
        <span>New document</span>
      </div>
      <Stepper
        label="Preparation steps"
        steps={steps}
        onStepChange={(id) => {
          if (locked) return;
          if (id === '1' || id === '2' || id === '3') {
            onBackToStep?.(Number(id) as 1 | 2 | 3);
          }
        }}
      />
      <Button
        label={locked ? 'Exit local signing' : 'Save & exit'}
        variant="secondary"
        onClick={onSaveExit}
      />
    </header>
  );
}
