import { CalendarRange, Files, HardDrive, History, Image, Video, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { StatKey, StatValue } from '../lib/library-stats';

const STAT_ICONS: Record<StatKey, LucideIcon> = {
  files: Files,
  images: Image,
  videos: Video,
  storage: HardDrive,
  years: CalendarRange,
  lastBackup: History,
};

function Stat({ stat }: { stat: StatValue }) {
  const Icon = STAT_ICONS[stat.key];
  return (
    <div className="flex min-w-0 flex-col gap-3 bg-surface p-4">
      <dt className="flex items-center gap-1.5 text-caption text-muted-foreground">
        <Icon aria-hidden className="size-3.5 text-subtle-foreground" />
        {stat.label}
      </dt>
      <dd className="min-w-0">
        {stat.value === null ? (
          <span className="text-title text-subtle-foreground">
            <span aria-hidden>—</span>
            <span className="sr-only">No data yet</span>
          </span>
        ) : (
          <span className="block truncate text-title tabular-nums">{stat.value}</span>
        )}
        {stat.detail && <span className="mt-0.5 block truncate text-caption text-muted-foreground">{stat.detail}</span>}
      </dd>
    </div>
  );
}

/** Six statistics in a hairline grid (2 / 3 / 6 columns), so dividers are always even. */
export function LibraryOverview({
  stats,
  hasData,
  scanNote,
}: {
  stats: readonly StatValue[];
  hasData: boolean;
  /** Shown before the first backup when a scan exists, e.g. "Latest scan: 2,000 photos and videos, ready to organise." */
  scanNote?: string | null;
}) {
  return (
    <section aria-labelledby="library-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="library-heading" className="text-heading">
          Library overview
        </h2>
        {!hasData && <Badge variant="muted">No backups yet</Badge>}
      </div>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border shadow-panel sm:grid-cols-3 xl:grid-cols-6">
        {stats.map((stat) => (
          <Stat key={stat.key} stat={stat} />
        ))}
      </dl>
      <p className="text-caption text-muted-foreground">
        {hasData
          ? 'Totals from your most recent backup, counted from files that were copied and verified.'
          : (scanNote ?? 'These totals fill in after your first backup. They are counted from your own files, on this device.')}
      </p>
    </section>
  );
}
