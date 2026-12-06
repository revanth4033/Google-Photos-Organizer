import type { ReactNode } from 'react';
import { Panel } from '@/components/shared/Panel';
import { cn } from '@/lib/utils';

export function SettingsSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-heading`} className="grid gap-4 lg:grid-cols-[14rem_1fr] lg:gap-10">
      <div className="space-y-1">
        <h2 id={`${id}-heading`} className="text-heading">
          {title}
        </h2>
        <p className="text-caption text-muted-foreground">{description}</p>
      </div>
      <Panel className="divide-y">{children}</Panel>
    </section>
  );
}

export function SettingsRow({
  label,
  description,
  control,
  htmlFor,
  className,
}: {
  label: ReactNode;
  description?: ReactNode;
  control?: ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  const Label = htmlFor ? 'label' : 'p';
  return (
    <div className={cn('flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between', className)}>
      <div className="min-w-0 space-y-0.5">
        <Label htmlFor={htmlFor} className="flex items-center gap-2 font-medium">
          {label}
        </Label>
        {description && <div className="text-caption text-muted-foreground">{description}</div>}
      </div>
      {control && <div className="flex shrink-0 items-center gap-2">{control}</div>}
    </div>
  );
}
