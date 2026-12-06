import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** A bordered surface for grouping related content. The one container primitive in the app. */
export function Panel({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('rounded-lg border bg-surface shadow-panel', className)} {...props} />;
}

/** Dashed placeholder area for "nothing selected yet" states. */
export function PlaceholderPanel({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border-strong bg-surface-sunken/50 px-6 py-10 text-center',
        className,
      )}
      {...props}
    />
  );
}
