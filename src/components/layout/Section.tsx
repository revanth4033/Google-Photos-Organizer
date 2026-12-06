import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface SectionProps {
  readonly title: string;
  readonly description?: ReactNode;
  /** Optional leading marker, e.g. a step number. */
  readonly marker?: ReactNode;
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
  readonly id?: string;
}

/** A titled content section. Sections are separated by whitespace, not by cards. */
export function Section({ title, description, marker, actions, children, className, id }: SectionProps) {
  const headingId = id ? `${id}-heading` : undefined;
  return (
    <section aria-labelledby={headingId} className={cn('space-y-stack', className)}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          {marker}
          <div className="min-w-0 space-y-0.5">
            <h2 id={headingId} className="text-heading">
              {title}
            </h2>
            {description && <p className="text-muted-foreground">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}
