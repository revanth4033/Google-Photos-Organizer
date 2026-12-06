import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  readonly title: string;
  readonly description?: ReactNode;
  readonly actions?: ReactNode;
  readonly className?: string;
}

export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <header className={cn('mb-section flex flex-wrap items-end justify-between gap-x-8 gap-y-4', className)}>
      {/* The title column keeps a readable minimum width; actions wrap below it when space runs out. */}
      <div className="min-w-[min(100%,24rem)] flex-1 space-y-1">
        <h1 className="text-display">{title}</h1>
        {description && <p className="max-w-prose text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex max-w-full shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}
