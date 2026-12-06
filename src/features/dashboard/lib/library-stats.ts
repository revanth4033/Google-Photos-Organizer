import { formatBytes, formatCount, formatDateTime } from '@/lib/utils';
import type { OrganiseSession, Session } from '@/types';

export type StatKey = 'files' | 'images' | 'videos' | 'storage' | 'years' | 'lastBackup';

export interface StatValue {
  readonly key: StatKey;
  readonly label: string;
  /** Null when there is no real data yet — rendered as an explicit empty value, never a fake number. */
  readonly value: string | null;
  readonly detail: string | null;
}

const SESSION_STATUS_LABELS: Record<Session['status'], string> = {
  scanning: 'Scanning',
  running: 'Organising',
  completed: 'Completed',
  'completed-with-errors': 'Completed with errors',
  failed: 'Failed',
  cancelled: 'Cancelled',
  stopped: 'Stopped',
  interrupted: 'Interrupted',
};

export function sessionStatusLabel(status: Session['status']): string {
  return SESSION_STATUS_LABELS[status];
}

function yearRange(session: OrganiseSession): string | null {
  const years = session.years.flatMap((y) => (y.year === null ? [] : [y.year]));
  if (years.length === 0) return null;
  const min = Math.min(...years);
  const max = Math.max(...years);
  return min === max ? String(min) : `${min}–${max}`;
}

/**
 * Dashboard statistics, from organisation runs (backups). Totals come from
 * the most recent run that copied files; "last backup" reflects the most
 * recent run of any outcome. `sessions` must be ordered newest first.
 */
export function deriveLibraryStats(sessions: readonly Session[]): StatValue[] {
  const runs = sessions.filter((s): s is OrganiseSession => s.kind === 'organise');
  const latest = runs[0] ?? null;
  const withCopies =
    runs.find((s) => (s.status === 'completed' || s.status === 'completed-with-errors') && s.counts.copiedFiles > 0) ?? null;
  const counts = withCopies?.counts ?? null;
  const stat = (key: StatKey, label: string, value: string | null, detail: string | null = null): StatValue => ({
    key,
    label,
    value,
    detail,
  });

  return [
    stat('files', 'Files copied', counts ? formatCount(counts.copiedFiles) : null),
    stat('images', 'Images copied', counts ? formatCount(counts.copiedImages) : null),
    stat('videos', 'Videos copied', counts ? formatCount(counts.copiedVideos) : null),
    stat('storage', 'Backup size', counts ? formatBytes(counts.copiedBytes) : null),
    stat(
      'years',
      'Years organised',
      withCopies ? formatCount(withCopies.years.filter((y) => y.year !== null).length) : null,
      withCopies ? yearRange(withCopies) : null,
    ),
    stat(
      'lastBackup',
      'Last backup',
      latest ? sessionStatusLabel(latest.status) : null,
      latest ? formatDateTime(latest.finishedAt ?? latest.createdAt) : null,
    ),
  ];
}
