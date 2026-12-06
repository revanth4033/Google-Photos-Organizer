import { Loader2, ShieldCheck, X } from 'lucide-react';
import { useEffect } from 'react';
import { Panel } from '@/components/shared/Panel';
import { Button } from '@/components/ui/button';
import { formatBytes, formatCount, formatDuration } from '@/lib/utils';
import { useScanStore } from '@/stores';
import type { ScanPhase } from '@/types';
import { cancelScan } from '../lib/scan-actions';

const PHASE_LABELS: Record<ScanPhase, string> = {
  discovering: 'Finding photos, videos and metadata…',
  matching: 'Matching metadata to photos and videos…',
  finalising: 'Building your inventory…',
};

function Counter({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 bg-surface px-4 py-3">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="truncate text-heading tabular-nums">{value}</dd>
    </div>
  );
}

/** Warn before closing the tab while a scan is running. */
function useLeaveWarning(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [active]);
}

export function ScanProgressView() {
  const status = useScanStore((s) => s.status);
  const progress = useScanStore((s) => s.progress);
  const cancelling = status === 'cancelling';
  useLeaveWarning(status !== 'idle');

  const phase = progress?.phase ?? 'discovering';

  return (
    <div className="space-y-section">
      <Panel className="space-y-4 p-5" aria-busy="true">
        <div className="flex flex-wrap items-start gap-3">
          <Loader2 aria-hidden className="mt-0.5 size-5 shrink-0 animate-spin text-brand" />
          <div className="min-w-0 flex-1 space-y-0.5">
            <h2 className="text-title">{cancelling ? 'Cancelling scan…' : 'Scanning your Takeout folder'}</h2>
            <p className="text-muted-foreground" aria-live="polite">
              {cancelling ? 'Stopping after the current batch of files.' : PHASE_LABELS[phase]}
            </p>
          </div>
          <Button variant="outline" onClick={cancelScan} disabled={cancelling}>
            <X />
            {cancelling ? 'Cancelling…' : 'Cancel scan'}
          </Button>
        </div>

        <div
          className="relative h-1 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Scan progress"
          aria-valuetext={`${formatCount(progress?.filesFound ?? 0)} files found`}
        >
          <div className="absolute inset-y-0 w-1/4 animate-indeterminate rounded-full bg-brand" />
        </div>

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-3 lg:grid-cols-6">
          <Counter label="Folders" value={formatCount(progress?.directoriesScanned ?? 0)} />
          <Counter label="Files found" value={formatCount(progress?.filesFound ?? 0)} />
          <Counter label="Photos & videos" value={formatCount(progress?.mediaFound ?? 0)} />
          <Counter label="Metadata files" value={formatCount(progress?.jsonFound ?? 0)} />
          <Counter label="Media size" value={formatBytes(progress?.mediaBytes ?? 0)} />
          <Counter label="Problems" value={formatCount(progress?.issueCount ?? 0)} />
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-caption text-muted-foreground">
          <p className="min-w-0 flex-1 truncate font-mono" title={progress?.currentPath ?? undefined}>
            {progress?.currentPath ?? ' '}
          </p>
          <p className="tabular-nums">Elapsed {formatDuration(progress?.elapsedMs ?? 0)}</p>
        </div>
      </Panel>

      <p className="flex items-start gap-2 text-caption text-muted-foreground">
        <ShieldCheck aria-hidden className="mt-px size-3.5 shrink-0 text-success" />
        Read-only: files are listed and only the small metadata files are opened. Nothing is copied, moved or changed.
        Keep this tab open until the scan finishes.
      </p>
    </div>
  );
}
