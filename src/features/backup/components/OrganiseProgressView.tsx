import { Loader2, ShieldCheck, X } from 'lucide-react';
import { useEffect } from 'react';
import { Panel } from '@/components/shared/Panel';
import { Button } from '@/components/ui/button';
import { formatBytes, formatCount, formatDuration } from '@/lib/utils';
import { useOrganiseStore } from '@/stores';
import { cancelOrganising } from '../lib/organise-actions';

function Counter({ label, value, tone }: { label: string; value: string; tone?: 'success' | 'warning' | 'danger' }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 bg-surface px-4 py-3">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd
        className={
          tone === 'success'
            ? 'truncate text-heading text-success tabular-nums'
            : tone === 'danger'
              ? 'truncate text-heading text-destructive tabular-nums'
              : tone === 'warning'
                ? 'truncate text-heading text-warning tabular-nums'
                : 'truncate text-heading tabular-nums'
        }
      >
        {value}
      </dd>
    </div>
  );
}

/** Warn before closing the tab while files are being copied. */
function useLeaveWarning(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [active]);
}

/** Live copy progress. Only this component subscribes to progress, so the rest of the app doesn't re-render. */
export function OrganiseProgressView() {
  const status = useOrganiseStore((s) => s.status);
  const progress = useOrganiseStore((s) => s.progress);
  const cancelling = status === 'cancelling';
  useLeaveWarning(status !== 'idle');

  const total = progress?.totalBytes ?? 0;
  const done = progress?.bytesDone ?? 0;
  const fraction = total > 0 ? done / total : progress && progress.totalFiles > 0 ? (progress.totalFiles - progress.pendingFiles) / progress.totalFiles : 0;
  const percent = Math.min(100, Math.floor(fraction * 100));
  const finalCheck = progress?.phase === 'final-check';

  return (
    <div className="space-y-section">
      <Panel className="space-y-4 p-5" aria-busy="true">
        <div className="flex flex-wrap items-start gap-3">
          <Loader2 aria-hidden className="mt-0.5 size-5 shrink-0 animate-spin text-brand" />
          <div className="min-w-[min(100%-2rem,20rem)] flex-1 space-y-0.5">
            <h2 className="text-title">{cancelling ? 'Cancelling…' : 'Organising your library'}</h2>
            <p className="text-muted-foreground" aria-live="polite">
              {cancelling
                ? 'Finishing the files in progress safely. Files already copied are kept.'
                : finalCheck
                  ? 'Final check: confirming every copy is in place…'
                  : 'Copying and verifying files…'}
            </p>
          </div>
          <Button variant="outline" onClick={cancelOrganising} disabled={cancelling || !progress}>
            <X />
            {cancelling ? 'Cancelling…' : 'Cancel'}
          </Button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-display tabular-nums">{percent}%</span>
            <span className="text-caption text-muted-foreground tabular-nums">
              {formatBytes(done)} of {formatBytes(total)}
            </span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label="Organisation progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <div className="h-full rounded-full bg-brand transition-[width] duration-300 ease-out" style={{ width: `${percent}%` }} />
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-4">
          <Counter
            label="Copied and verified"
            value={`${formatCount(progress?.copiedFiles ?? 0)} / ${formatCount(progress?.totalFiles ?? 0)}`}
            tone="success"
          />
          <Counter label="Skipped (identical)" value={formatCount(progress?.skippedFiles ?? 0)} />
          <Counter label="Failed" value={formatCount(progress?.failedFiles ?? 0)} tone={progress?.failedFiles ? 'danger' : undefined} />
          <Counter label="Still to do" value={formatCount(progress?.pendingFiles ?? 0)} />
        </dl>

        <div className="grid gap-x-4 gap-y-1 text-caption text-muted-foreground sm:grid-cols-[1fr_auto]">
          <p className="min-w-0 truncate">
            {progress?.currentFile ? (
              <>
                <span className="font-mono text-foreground" title={progress.currentFile}>
                  {progress.currentFile}
                </span>
                {progress.currentFolder && <> → {progress.currentFolder}</>}
              </>
            ) : (
              ' '
            )}
          </p>
          <p className="tabular-nums">
            Elapsed {formatDuration(progress?.elapsedMs ?? 0)} ·{' '}
            {progress?.etaMs != null ? `about ${formatDuration(progress.etaMs)} left` : 'estimating time left…'}
          </p>
        </div>
      </Panel>

      <p className="flex items-start gap-2 text-caption text-muted-foreground">
        <ShieldCheck aria-hidden className="mt-px size-3.5 shrink-0 text-success" />
        Files are copied, never moved. Your Takeout folder isn’t changed and nothing in the destination is overwritten. A
        file counts as copied only after it has been written completely and verified. If this tab closes, you can resume
        where it stopped.
      </p>
    </div>
  );
}
