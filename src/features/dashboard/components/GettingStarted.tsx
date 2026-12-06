import { ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';

const STEPS: readonly { title: string; body: ReactNode }[] = [
  {
    title: 'Export from Google Takeout',
    body: (
      <>
        Select Google Photos at{' '}
        <a
          href="https://takeout.google.com"
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-center gap-0.5 font-medium text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground"
        >
          takeout.google.com
          <ExternalLink aria-hidden className="size-3" />
        </a>{' '}
        and download every ZIP part, then extract them all into one folder.
      </>
    ),
  },
  {
    title: 'Choose your Takeout folder and a destination',
    body: 'Select the folder holding the extracted Takeout parts, then the folder on your Mac where the organised library should live.',
  },
  {
    title: 'Scan, then organise',
    body: 'The scan checks every photo, video and metadata file. Organising sorts them into year folders. Your originals are never changed.',
  },
];

export function GettingStarted() {
  return (
    <section aria-labelledby="getting-started-heading" className="flex flex-col gap-3">
      <h2 id="getting-started-heading" className="text-heading">
        Getting started
      </h2>
      <ol className="flex flex-col">
        {STEPS.map((step, index) => (
          <li key={step.title} className="relative flex gap-4 pb-6 last:pb-0">
            {index < STEPS.length - 1 && (
              <span aria-hidden className="absolute top-7 bottom-1 left-3 w-px bg-border" />
            )}
            <span className="relative flex size-6 shrink-0 items-center justify-center rounded-full border bg-surface text-caption font-medium text-muted-foreground tabular-nums">
              {index + 1}
            </span>
            <div className="space-y-0.5 pt-0.5">
              <p className="font-medium">{step.title}</p>
              <p className="text-muted-foreground">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
