import { CircleAlert, FileSearch, History, KeyRound, TriangleAlert } from 'lucide-react';
import { Panel } from '@/components/shared/Panel';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatCount, formatDateTime } from '@/lib/utils';
import { selectLatestOrganise, selectLatestScan, useBackupDraftStore, useScanStore, useSessionStore } from '@/stores';
import type { ScanSession } from '@/types';
import { openOrganiseDetails } from '../lib/organise-actions';
import { openScanResults, type StartScanProblem } from '../lib/scan-actions';
import { reconnectSource } from '../lib/source-actions';

const PROBLEM_TEXT: Record<StartScanProblem['kind'], { title: string; body: string }> = {
  'source-permission': {
    title: 'The Takeout folder needs permission',
    body: 'Allow read access to your Takeout folder when Chrome asks, or select it again.',
  },
  'destination-permission': {
    title: 'The destination folder needs permission',
    body: 'Allow access to the destination folder when Chrome asks, or choose it again.',
  },
  'same-folder': {
    title: 'Choose a different destination',
    body: 'The destination is the same folder as your Takeout folder. Keep your originals separate from the organised library.',
  },
  'source-inside-output': {
    title: 'The Takeout folder is inside the output folder',
    body: 'Your Takeout folder is inside the “Google Photos Backup” folder of this destination, so copying would write into it. Choose a different destination.',
  },
  'destination-inside-source': {
    title: 'Choose a destination outside the Takeout folder',
    body: 'The destination is inside your Takeout folder. The organised library must be created somewhere else so your originals are never mixed with it.',
  },
};

/** A pre-flight problem found when Start Scan was pressed. */
export function StartScanProblemAlert({ problem }: { problem: StartScanProblem }) {
  const text = PROBLEM_TEXT[problem.kind];
  return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertTitle>{text.title}</AlertTitle>
      <AlertDescription>
        <p>{text.body}</p>
      </AlertDescription>
    </Alert>
  );
}

/** Why the last scan stopped, with a reconnect action when access was lost. */
export function ScanFailureAlert() {
  const failure = useScanStore((s) => s.failure);
  const source = useBackupDraftStore((s) => s.source);
  if (!failure) return null;

  const lostAccess = failure.code === 'permission-denied';
  return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertTitle>{lostAccess ? 'Access to the Takeout folder was lost' : 'The scan could not finish'}</AlertTitle>
      <AlertDescription>
        <p>{failure.message}</p>
        {lostAccess && source.status === 'selected' && source.folder.permission !== 'granted' && (
          <Button size="sm" variant="outline" className="mt-2" onClick={() => void reconnectSource()}>
            <KeyRound />
            Reconnect folder
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

function InterruptedNotice({ session }: { session: ScanSession }) {
  const found = session.progress ? ` after finding ${formatCount(session.progress.filesFound)} files` : '';
  return (
    <Alert variant="warning">
      <TriangleAlert />
      <AlertTitle>Your last scan didn’t finish</AlertTitle>
      <AlertDescription>
        <p>
          The scan of “{session.sourceName}” started {formatDateTime(session.createdAt)} stopped{found}, probably because
          the tab was closed or reloaded. Scanning only reads your files, so it’s safe to start again: press Start Scan.
        </p>
      </AlertDescription>
    </Alert>
  );
}

function LastScanPanel({ session }: { session: ScanSession }) {
  return (
    <Panel className="flex flex-wrap items-center gap-3 px-4 py-3">
      <History aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <p className="min-w-[min(100%-1.75rem,16rem)] flex-1 text-muted-foreground">
        Last scan: <span className="font-medium text-foreground">{session.sourceName}</span> ·{' '}
        {formatDateTime(session.finishedAt ?? session.createdAt)}
        {session.summary && ` · ${formatCount(session.summary.mediaCount)} photos and videos`}
      </p>
      {session.hasResults && (
        <Button variant="outline" size="sm" onClick={() => void openScanResults(session.id)}>
          <FileSearch />
          View results
        </Button>
      )}
    </Panel>
  );
}

/** Shown on the selection step: an interrupted scan, or a shortcut to the last results. */
export function PreviousScanNotice() {
  const latest = useSessionStore(selectLatestScan);
  if (!latest) return null;
  if (latest.status === 'interrupted') return <InterruptedNotice session={latest} />;
  if (latest.status === 'completed') return <LastScanPanel session={latest} />;
  return null;
}

/** A backup that stopped part-way (closed tab, cancel, lost access, full disk) can be resumed. */
export function UnfinishedBackupNotice() {
  const latest = useSessionStore(selectLatestOrganise);
  if (!latest || !['interrupted', 'stopped', 'cancelled'].includes(latest.status)) return null;
  const { counts } = latest;
  const remaining = counts.totalFiles - counts.copiedFiles - counts.skippedFiles;
  if (remaining <= 0) return null;
  return (
    <Alert variant="warning">
      <TriangleAlert />
      <AlertTitle>Your last backup didn’t finish</AlertTitle>
      <AlertDescription>
        <p>
          {formatCount(counts.copiedFiles)} of {formatCount(counts.totalFiles)} files were copied into “{latest.destinationName}”
          before it stopped ({formatDateTime(latest.updatedAt)}). Files already copied won’t be copied again.
        </p>
        <Button size="sm" variant="outline" className="mt-2" onClick={() => void openOrganiseDetails(latest.id)}>
          <FileSearch />
          View and resume
        </Button>
      </AlertDescription>
    </Alert>
  );
}
