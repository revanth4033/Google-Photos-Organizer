import type { ReactNode } from 'react';

/** One cell of a hairline statistics grid (`<dl className="grid gap-px … bg-border">`). */
export function Stat({ label, value, detail }: { label: string; value: string; detail?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 bg-surface p-4">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="min-w-0">
        <span className="block truncate text-title tabular-nums">{value}</span>
        {detail && <span className="mt-0.5 block truncate text-caption text-muted-foreground">{detail}</span>}
      </dd>
    </div>
  );
}
