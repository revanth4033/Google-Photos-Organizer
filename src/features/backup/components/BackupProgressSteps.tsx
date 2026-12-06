import { cn } from '@/lib/utils';
import type { WorkflowStep } from '@/types';

const STEPS = ['Select', 'Scan', 'Review', 'Organise', 'Complete'] as const;

const STEP_INDEX: Record<WorkflowStep, number> = {
  'select-sources': 0,
  scanning: 1,
  'scan-results': 2,
  'organise-setup': 3,
  organising: 3,
  'organise-complete': 4,
};

/** Compact overview of the whole workflow, so users know what comes after selection. */
export function BackupProgressSteps({ step }: { step: WorkflowStep }) {
  const current = STEP_INDEX[step];
  return (
    <ol aria-label="Backup progress" className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-caption sm:gap-x-2">
      {STEPS.map((label, index) => (
        <li key={label} className="flex items-center gap-1.5 sm:gap-2" aria-current={index === current ? 'step' : undefined}>
          {index > 0 && <span aria-hidden className="h-px w-2 bg-border-strong sm:w-6" />}
          <span
            className={cn(
              'rounded-full px-2 py-0.5 font-medium',
              index === current && 'bg-foreground text-background',
              index < current && 'text-foreground',
              index > current && 'text-subtle-foreground',
            )}
          >
            {label}
          </span>
        </li>
      ))}
    </ol>
  );
}
