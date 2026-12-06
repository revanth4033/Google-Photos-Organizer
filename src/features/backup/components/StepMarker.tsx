import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export function StepMarker({ step, complete }: { step: number; complete: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'mt-px flex size-6 shrink-0 items-center justify-center rounded-full border text-caption font-semibold tabular-nums transition-colors',
        complete ? 'border-brand bg-brand text-brand-foreground' : 'bg-surface text-muted-foreground',
      )}
    >
      {complete ? <Check className="size-3.5" strokeWidth={3} /> : step}
    </span>
  );
}
