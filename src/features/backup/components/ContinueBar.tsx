import { Loader2, ScanSearch } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { selectCanStartScan, useBackupDraftStore } from '@/stores';

function hint(hasSource: boolean, hasDestination: boolean): string {
  if (!hasSource && !hasDestination) return 'Select your Takeout folder and a destination to continue.';
  if (!hasSource) return 'Select your Google Takeout folder to continue.';
  if (!hasDestination) return 'Choose a destination folder to continue.';
  return 'Allow access to both folders to continue.';
}

/** Floating action bar for the selection step. */
export function ContinueBar({ checking, onStart }: { checking: boolean; onStart: () => void }) {
  const source = useBackupDraftStore((s) => s.source);
  const destination = useBackupDraftStore((s) => s.destination);
  const canStart = useBackupDraftStore(selectCanStartScan);
  const hasSource = source.status === 'selected';
  const hasDestination = destination.status === 'selected';

  return (
    <div className="sticky bottom-4 z-10 mt-section">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-surface/95 py-2.5 pr-2.5 pl-4 shadow-overlay backdrop-blur">
        <p className="min-w-0 truncate text-muted-foreground" aria-live="polite">
          {canStart && hasSource && hasDestination ? (
            <>
              <span className="font-medium text-foreground">{source.folder.name}</span> → {destination.folder.name}
            </>
          ) : (
            hint(hasSource, hasDestination)
          )}
        </p>
        <Button className="ml-auto" onClick={onStart} disabled={!canStart || checking}>
          {checking ? <Loader2 className="animate-spin" /> : <ScanSearch />}
          {checking ? 'Checking…' : 'Start Scan'}
        </Button>
      </div>
    </div>
  );
}
