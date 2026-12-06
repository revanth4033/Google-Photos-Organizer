import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { formatCount } from '@/lib/utils';

/** Rows shown per list before truncating, to keep the page fast for very large libraries. */
const MAX_ROWS = 200;

type Tone = 'neutral' | 'warning' | 'danger';

interface FindingProps<T> {
  readonly title: string;
  readonly description: string;
  readonly items: readonly T[];
  readonly tone?: Tone;
  readonly render: (item: T) => ReactNode;
  readonly itemKey: (item: T) => string;
}

const BADGE_FOR_TONE = { neutral: 'muted', warning: 'warning', danger: 'danger' } as const;

/** One expandable category of findings. Empty categories say "None" rather than disappearing. */
export function Finding<T>({ title, description, items, tone = 'neutral', render, itemKey }: FindingProps<T>) {
  const count = items.length;
  const header = (
    <>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="font-medium">{title}</p>
        <p className="text-caption text-muted-foreground">{description}</p>
      </div>
      {count === 0 ? (
        <span className="text-caption text-subtle-foreground">None</span>
      ) : (
        <Badge variant={BADGE_FOR_TONE[tone]} className="tabular-nums">
          {formatCount(count)}
        </Badge>
      )}
    </>
  );

  if (count === 0) {
    return <li className="flex items-center gap-3 py-3 pr-4 pl-11">{header}</li>;
  }

  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-accent/50 [&::-webkit-details-marker]:hidden">
          <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
          {header}
        </summary>
        <div className="border-t bg-surface-sunken/60 px-4 py-3 pl-11">
          <ul className="max-h-96 space-y-1.5 overflow-y-auto font-mono text-caption">
            {items.slice(0, MAX_ROWS).map((item) => (
              <li key={itemKey(item)} className="break-all">
                {render(item)}
              </li>
            ))}
          </ul>
          {count > MAX_ROWS && (
            <p className="mt-2 text-caption text-muted-foreground">
              Showing the first {formatCount(MAX_ROWS)} of {formatCount(count)}.
            </p>
          )}
        </div>
      </details>
    </li>
  );
}

export const Muted = ({ children }: { children: ReactNode }) => <span className="font-sans text-muted-foreground">{children}</span>;

/** Container for a list of <Finding> rows. */
export function FindingsList({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul className="divide-y rounded-lg border bg-surface shadow-panel" aria-label={label}>
      {children}
    </ul>
  );
}
