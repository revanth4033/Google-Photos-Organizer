import { FileSearch, RotateCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { paths } from '@/app/paths';
import { Panel } from '@/components/shared/Panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { openOrganiseDetails } from '@/features/backup/lib/organise-actions';
import { openScanResults } from '@/features/backup/lib/scan-actions';
import { sessionStatusLabel } from '@/features/dashboard/lib/library-stats';
import { formatBytes, formatCount, formatDateTime } from '@/lib/utils';
import type { OrganiseSession, ScanSession, Session } from '@/types';

const STATUS_VARIANT = {
  scanning: 'brand',
  running: 'brand',
  completed: 'success',
  'completed-with-errors': 'warning',
  failed: 'danger',
  cancelled: 'muted',
  stopped: 'danger',
  interrupted: 'warning',
} as const satisfies Record<Session['status'], string>;

function describeScan(session: ScanSession): string {
  const { summary, progress } = session;
  if (summary) {
    return `${formatCount(summary.mediaCount)} photos and videos · ${formatBytes(summary.mediaBytes)} · ${formatCount(summary.yearCount)} years`;
  }
  if (session.errorMessage) return session.errorMessage;
  if (progress) return `Stopped after ${formatCount(progress.filesFound)} files`;
  return '';
}

function describeRun(session: OrganiseSession): string {
  const { counts } = session;
  const parts = [
    `${formatCount(counts.copiedFiles)} of ${formatCount(counts.totalFiles)} files copied`,
    formatBytes(counts.copiedBytes),
  ];
  if (counts.skippedFiles > 0) parts.push(`${formatCount(counts.skippedFiles)} skipped`);
  if (counts.failedFiles > 0) parts.push(`${formatCount(counts.failedFiles)} failed`);
  return parts.join(' · ');
}

function Row({ session, title, detail, action }: { session: Session; title: string; detail: string; action: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="min-w-[min(100%,16rem)] flex-1">
        <p className="font-medium">{title}</p>
        <p className="truncate text-caption text-muted-foreground">
          {session.sourceName} → {session.destinationName}
        </p>
        <p className="truncate text-caption text-muted-foreground">{detail}</p>
      </div>
      <Badge variant={STATUS_VARIANT[session.status]}>{sessionStatusLabel(session.status)}</Badge>
      {action}
    </li>
  );
}

/** Organisation runs (backups). */
export function BackupList({ sessions }: { sessions: readonly OrganiseSession[] }) {
  const navigate = useNavigate();
  async function view(id: string) {
    if (await openOrganiseDetails(id)) await navigate(paths.newBackup);
  }
  return (
    <Panel>
      <ul className="divide-y">
        {sessions.map((session) => {
          const resumable = session.status === 'stopped' || session.status === 'interrupted' || session.status === 'cancelled';
          return (
            <Row
              key={session.id}
              session={session}
              title={`Backup · ${formatDateTime(session.createdAt)}`}
              detail={describeRun(session)}
              action={
                <Button variant="outline" size="sm" onClick={() => void view(session.id)} disabled={session.status === 'running'}>
                  {resumable ? <RotateCw /> : <FileSearch />}
                  {resumable ? 'View and resume' : 'View details'}
                </Button>
              }
            />
          );
        })}
      </ul>
    </Panel>
  );
}

/** Scan sessions (Phase 02). */
export function ScanList({ sessions }: { sessions: readonly ScanSession[] }) {
  const navigate = useNavigate();
  async function viewResults(id: string) {
    if (await openScanResults(id)) await navigate(paths.newBackup);
  }
  return (
    <Panel>
      <ul className="divide-y">
        {sessions.map((session) => (
          <Row
            key={session.id}
            session={session}
            title={`Scan · ${formatDateTime(session.createdAt)}`}
            detail={describeScan(session)}
            action={
              session.status === 'completed' && session.hasResults ? (
                <Button variant="outline" size="sm" onClick={() => void viewResults(session.id)}>
                  <FileSearch />
                  View results
                </Button>
              ) : null
            }
          />
        ))}
      </ul>
    </Panel>
  );
}
