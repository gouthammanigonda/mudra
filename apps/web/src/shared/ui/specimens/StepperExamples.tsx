import { useState } from 'react';
import { Stepper, Typography, type StepItem } from '../index';

export function StepperExamples({
  variant = 'interactive',
}: {
  variant?: 'interactive' | 'locked' | 'progress';
}) {
  const [visited, setVisited] = useState('None');
  const steps: readonly StepItem[] = [
    { id: 'upload', label: 'Upload', state: 'completed', canVisit: true },
    {
      id: 'recipients',
      label: 'Recipients',
      state: variant === 'progress' ? 'completed' : 'error',
      canVisit: true,
    },
    { id: 'prepare', label: 'Prepare', state: 'active' },
    { id: 'send', label: 'Send', state: 'upcoming' },
  ];
  return (
    <section className="mudra-specimen-panel">
      <Typography as="h2" role="section-title">
        CMP-15 Preparation stepper
      </Typography>
      <Stepper
        label={variant === 'interactive' ? 'Preparation steps' : 'Preparation steps ' + variant}
        steps={steps}
        {...(variant === 'locked' ? {} : { onStepChange: setVisited })}
      />
      <p role="status">Requested step: {visited}</p>
    </section>
  );
}
