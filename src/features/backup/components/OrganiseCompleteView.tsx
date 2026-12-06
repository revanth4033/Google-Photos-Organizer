import { CircleAlert, CircleCheck, CircleX, FolderOpen, LayoutDashboard, ListChecks, RotateCw, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { paths } from '@/app/paths';
import { Section } from '@/components/layout/Section';
import { Panel } from '@/components/shared/Panel';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatBytes, formatCount, formatDateTime, formatDuration } from '@/lib/utils';
import { BACKUP_ROOT_FOLDER, summariseItemYears } from '@/services/organiser';
import { useBackupDraftStore, useOrganiseStore } from '@/stores';
import type { OrganiseItem, OrganiseSession } from '@/types';
import { browseBackupFolder, resumeOrganising } from '../lib/organise-actions';
import { Finding, FindingsList, Muted } from './Findings';
import { Stat } from './Stat';
import { YearTable } from './YearTable';

const targetPath = (item: OrganiseItem) => [...item.targetFolder.slice(1), item.targetName].join('/');

function Heading({ session }: { session: OrganiseSession }) {
  const { counts } = session;
  const icon = 'mt-1 size-5 shrink-0';
  switch (session.status) {
    case 'completed':
      return (
        <Head icon={<CircleCheck aria-hidden className={`${icon} text-success`} />} title="Backup complete">
          {counts.skippedFiles > 0
            ? `${formatCount(counts.copiedFiles)} files were copied and verified; ${formatCount(counts.skippedFiles)} identical files were already there.`
            : `All ${formatCount(counts.copiedFiles)} files were copied and verified.`}
        </Head>
      );
    case 'completed-with-errors':
      return (
        <Head icon={<TriangleAlert aria-hidden className={`${icon} text-warning`} />} title="Backup finished with problems">
          {formatCount(counts.failedFiles)} {counts.failedFiles === 1 ? 'file' : 'files'} could not be copied.{' '}
          {formatCount(counts.copiedFiles)} were copied and verified. The backup is not complete until they are retried.
        </Head>
      );
    case 'cancelled':
      return (
        <Head icon={<CircleX aria-hidden className={`${icon} text-muted-foreground`} />} title="Organising cancelled">
          {formatCount(counts.copiedFiles)} of {formatCount(counts.totalFiles)} files were copied before you cancelled. They are kept; resume to copy the rest.
        </Head>
      );
    case 'interrupted':
      return (
        <Head icon={<TriangleAlert aria-hidden className={`${icon} text-warning`} />} title="Organising was interrupted">
          The tab was closed or the browser stopped. {formatCount(counts.copiedFiles)} of {formatCount(counts.totalFiles)} files
          had been copied and verified; resume to finish.
        </Head>
      );
    case 'stopped':
      return (
        <Head icon={<CircleAlert aria-hidden className={`${icon} text-destructive`} />} title="Organising stopped">
          {session.errorMessage ?? 'Organising stopped.'} {formatCount(counts.copiedFiles)} of {formatCount(counts.totalFiles)} files
          were copied and verified before it stopped.
        </Head>
      );
    case 'running':
      return (
        <Head icon={<RotateCw aria-hidden className={`${icon} text-brand`} />} title="Organising in progress">
          This run is still in progress in another tab.
        </Head>
      );
  }
}

function Head({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex min-w-[min(100%,24rem)] flex-1 items-start gap-3">
      {icon}
      <div className="space-y-0.5">
        <h2 className="text-title">{title}</h2>
        <p className="text-muted-foreground">{children}</p>
      </div>
    </div>
  );
}

export function OrganiseCompleteView() {
  const view = useOrganiseStore((s) => s.view);
  const setStep = useBackupDraftStore((s) => s.setStep);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  if (!view) return <p className="text-muted-foreground">No organisation run to show.</p>;
  const { session, items } = view;
  const { counts } = session;

  const failed = items.filter((i) => i.status === 'failed');
  const skipped = items.filter((i) => i.status === 'skipped');
  const renamed = items.filter((i) => i.status === 'verified' && i.renamed);
  const unfinished = items.filter((i) => i.status === 'pending' || i.status === 'copying');
  const canResume = session.status !== 'running' && (failed.length > 0 || unfinished.length > 0);
  const years = items.length > 0 ? summariseItemYears(items, true) : session.years;

  async function resume() {
    setBusy(true);
    try {
      await resumeOrganising(session.id);
    } finally {
      setBusy(false);
    }
  }

  async function toDashboard() {
    setStep('select-sources');
    await navigate(paths.dashboard);
  }

  return (
    <div className="space-y-section">
      <div className="flex flex-wrap items-start gap-3">
        <Heading session={session} />
        <div className="ml-8 flex flex-wrap gap-2 sm:ml-0">
          {canResume && (
            <Button onClick={() => void resume()} disabled={busy}>
              <RotateCw />
              {unfinished.length > 0 ? `Resume (${formatCount(unfinished.length + failed.length)} files)` : `Retry ${formatCount(failed.length)} failed`}
            </Button>
          )}
          <Button variant="outline" onClick={() => void browseBackupFolder(session)}>
            <FolderOpen />
            Open destination folder
          </Button>
          <Button variant="outline" asChild>
            <a href="#organise-details">
              <ListChecks />
              View details
            </a>
          </Button>
          <Button variant="outline" onClick={() => void toDashboard()}>
            <LayoutDashboard />
            Return to Dashboard
          </Button>
        </div>
      </div>

      {session.stopReason === 'destination-permission' || session.stopReason === 'source-permission' ? (
        <Alert variant="warning">
          <TriangleAlert />
          <AlertTitle>Reconnect the folder to continue</AlertTitle>
          <AlertDescription>
            <p>Press Resume and allow access when Chrome asks. Files already copied are not copied again.</p>
          </AlertDescription>
        </Alert>
      ) : null}

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border shadow-panel sm:grid-cols-3 xl:grid-cols-6">
        <Stat label="Copied and verified" value={formatCount(counts.copiedFiles)} detail={`of ${formatCount(counts.totalFiles)} files`} />
        <Stat label="Images copied" value={formatCount(counts.copiedImages)} />
        <Stat label="Videos copied" value={formatCount(counts.copiedVideos)} />
        <Stat label="Data copied" value={formatBytes(counts.copiedBytes)} detail={`of ${formatBytes(counts.totalBytes)}`} />
        <Stat label="Skipped" value={formatCount(counts.skippedFiles)} detail={counts.skippedFiles > 0 ? 'identical file already there' : undefined} />
        <Stat
          label="Failed"
          value={formatCount(counts.failedFiles)}
          detail={counts.pendingFiles > 0 ? `${formatCount(counts.pendingFiles)} not yet copied` : undefined}
        />
      </dl>

      <Panel className="grid gap-x-6 gap-y-2 px-4 py-3 text-caption sm:grid-cols-[auto_1fr]">
        <span className="text-muted-foreground">Destination</span>
        <span className="font-mono break-all">
          {session.destinationName}/{BACKUP_ROOT_FOLDER}
        </span>
        <span className="text-muted-foreground">Source (unchanged)</span>
        <span className="font-mono break-all">{session.sourceName}</span>
        <span className="text-muted-foreground">Verification</span>
        <span>
          {session.verification === 'checksum'
            ? 'Thorough: each copy matches the original’s size and SHA-256 checksum.'
            : 'Standard: each copy exists and matches the original’s size (no checksum).'}
          {(session.status === 'completed' || session.status === 'completed-with-errors') &&
            ' A final check confirmed every copied file is still in place.'}
        </span>
        <span className="text-muted-foreground">Run</span>
        <span>
          Started {formatDateTime(session.createdAt)}
          {session.finishedAt && ` · ended ${formatDateTime(session.finishedAt)} · ${formatDuration(session.finishedAt - session.createdAt)}`}
        </span>
      </Panel>

      <Section id="organise-years" title="Copied by year">
        <YearTable years={years} emptyText="No files have been copied yet." />
      </Section>

      <Section id="organise-details" title="Details" description="Per-file results. Nothing is hidden: every file is copied, skipped, failed or still to do.">
        <FindingsList label="Organisation details">
          <Finding
            title="Failed"
            description="Not copied. The reason is shown for each file; retry once it is fixed."
            tone="danger"
            items={failed}
            itemKey={(i) => String(i.index)}
            render={(i) => (
              <>
                {i.sourcePath} <Muted>· {i.error?.message ?? 'Unknown error'}</Muted>
              </>
            )}
          />
          <Finding
            title="Not finished"
            description="Not copied yet because the run was cancelled, interrupted or stopped."
            tone="warning"
            items={unfinished}
            itemKey={(i) => String(i.index)}
            render={(i) => i.sourcePath}
          />
          <Finding
            title="Saved under a new name"
            description="The name was already taken, by a file already in the destination or by another photo with the same name in this backup, so the copy got a number. Both files were kept."
            items={renamed}
            itemKey={(i) => String(i.index)}
            render={(i) => (
              <>
                {i.name} <Muted>→ {targetPath(i)}</Muted>
              </>
            )}
          />
          <Finding
            title="Skipped"
            description="An identical file (same SHA-256) was already in the destination."
            items={skipped}
            itemKey={(i) => String(i.index)}
            render={(i) => (
              <>
                {i.sourcePath} <Muted>· identical to {targetPath(i)}</Muted>
              </>
            )}
          />
        </FindingsList>
      </Section>
    </div>
  );
}
