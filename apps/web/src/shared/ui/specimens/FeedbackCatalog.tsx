import type { ReactNode } from 'react';
import { OverlayExamples } from './OverlayExamples';
import overlaySource from './OverlayExamples.tsx?raw';
import { FeedbackExamples } from './FeedbackExamples';
import feedbackSource from './FeedbackExamples.tsx?raw';
import { PreviewGrid, type PreviewExample } from '../theme-patterns/PreviewGrid';
import { sourceModuleExample } from '../theme-patterns/sourceModuleExample';

export function getFeedbackExamples(): Record<string, readonly PreviewExample[]> {
  return {
    'CMP-20': (['menu', 'account', 'popover', 'tooltip'] as const).map((variant) =>
      sourceModuleExample(
        variant,
        variant,
        'OverlayExamples',
        { variant },
        overlaySource,
        (props) => <OverlayExamples {...props} />,
      ),
    ),
    'CMP-21': (['confirmation', 'wide', 'pending', 'sheet', 'left'] as const).map((variant) =>
      sourceModuleExample(
        variant,
        variant,
        'OverlayExamples',
        { variant },
        overlaySource,
        (props) => <OverlayExamples {...props} />,
      ),
    ),
    'CMP-22': (['notices', 'toast', 'loading'] as const).map((variant) =>
      sourceModuleExample(
        variant,
        variant,
        'FeedbackExamples',
        { variant },
        feedbackSource,
        (props) => <FeedbackExamples {...props} />,
      ),
    ),
    'CMP-23': (['empty', 'no-match', 'unavailable', 'error', 'conflict'] as const).map((variant) =>
      sourceModuleExample(
        variant,
        variant,
        'FeedbackExamples',
        { variant },
        feedbackSource,
        (props) => <FeedbackExamples {...props} />,
      ),
    ),
  };
}

const names: Record<string, string> = {
  'CMP-20': 'Menu, popover and tooltip',
  'CMP-21': 'Dialog and sheet',
  'CMP-22': 'Feedback',
  'CMP-23': 'Empty, error and access states',
};

export function getFeedbackSpecimens(): Record<string, ReactNode> {
  return Object.fromEntries(
    Object.entries(getFeedbackExamples()).map(([id, examples]) => [
      id,
      <PreviewGrid key={id} name={names[id] ?? id} examples={examples} wide />,
    ]),
  );
}
