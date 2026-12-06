import { History, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { paths } from '@/app/paths';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { useSessionStore } from '@/stores';
import { Section } from '@/components/layout/Section';
import type { OrganiseSession, ScanSession } from '@/types';
import { BackupList, ScanList } from './components/SessionList';

export function ActivityPage() {
  const sessions = useSessionStore((s) => s.sessions);
  const status = useSessionStore((s) => s.status);
  const error = useSessionStore((s) => s.error);
  const load = useSessionStore((s) => s.load);
  const backups = sessions.filter((s): s is OrganiseSession => s.kind === 'organise');
  const scans = sessions.filter((s): s is ScanSession => s.kind === 'scan');

  return (
    <>
      <PageHeader title="Activity" description="A history of the backups and scans you’ve run in this browser." />

      {status === 'error' ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>History unavailable</EmptyTitle>
            <EmptyDescription>{error}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void load()}>
              Try again
            </Button>
          </EmptyContent>
        </Empty>
      ) : status === 'ready' && sessions.length > 0 ? (
        <div className="space-y-section">
          <Section id="backups" title="Backups" description="Copies made into a Google Photos Backup folder.">
            {backups.length > 0 ? (
              <BackupList sessions={backups} />
            ) : (
              <p className="text-muted-foreground">No backups yet. After a scan, choose Continue to Organise.</p>
            )}
          </Section>
          <Section id="scans" title="Scans" description="Read-only inventories of your Takeout folder.">
            {scans.length > 0 ? <ScanList sessions={scans} /> : <p className="text-muted-foreground">No scans yet.</p>}
          </Section>
        </div>
      ) : status === 'ready' ? (
        <Empty className="border border-dashed border-border-strong bg-surface-sunken/50">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="border bg-surface shadow-panel">
              <History className="text-muted-foreground" />
            </EmptyMedia>
            <EmptyTitle className="text-heading">No activity yet</EmptyTitle>
            <EmptyDescription>
              Each scan and backup will appear here with what it found or copied, when it ran and which folders it
              used. History is kept only in this browser on this Mac.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link to={paths.newBackup}>
                <Plus />
                Start New Backup
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="h-40 animate-pulse rounded-lg bg-muted" aria-busy="true" aria-label="Loading history" />
      )}
    </>
  );
}
