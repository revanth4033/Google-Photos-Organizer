import { FolderOpen, FolderSearch, KeyRound, Lock } from 'lucide-react';
import { Section } from '@/components/layout/Section';
import { Panel, PlaceholderPanel } from '@/components/shared/Panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useBrowserCapabilities } from '@/hooks/use-browser-capabilities';
import { supportsBackupWorkflow } from '@/lib/browser-support';
import { useBackupDraftStore } from '@/stores';
import type { HandlePermission, SourceFolder } from '@/types';
import { chooseSource, reconnectSource } from '../lib/source-actions';
import { StepMarker } from './StepMarker';

const PERMISSION_BADGES: Record<HandlePermission, { label: string; variant: 'success' | 'warning' | 'danger' }> = {
  granted: { label: 'Read access granted', variant: 'success' },
  prompt: { label: 'Needs permission', variant: 'warning' },
  denied: { label: 'Access denied', variant: 'danger' },
};

function SelectedSource({ folder, disabled }: { folder: SourceFolder; disabled?: boolean }) {
  const badge = PERMISSION_BADGES[folder.permission];
  return (
    <div className="space-y-3">
      <Panel className="flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-brand-subtle">
          <FolderSearch aria-hidden className="size-4 text-brand" />
        </div>
        <div className="min-w-[min(100%-2.75rem,16rem)] flex-1 space-y-0.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <p className="truncate font-medium" title={folder.name}>
              {folder.name}
            </p>
            <Badge variant={badge.variant}>{badge.label}</Badge>
          </div>
          <p className="flex items-center gap-1 text-caption text-muted-foreground">
            <Lock aria-hidden className="size-3 shrink-0" />
            Read-only. Every sub-folder is scanned; nothing in it is changed.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {folder.permission === 'prompt' && (
            <Button size="sm" onClick={() => void reconnectSource()} disabled={disabled}>
              <KeyRound />
              Allow access
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => void chooseSource()} disabled={disabled}>
            Change…
          </Button>
        </div>
      </Panel>
      {folder.permission === 'prompt' && (
        <p className="text-caption text-muted-foreground">
          Chrome asks again for permission each time the app is reopened, unless you choose “Allow on every visit”.
        </p>
      )}
    </div>
  );
}

export function SourceSelection({ disabled }: { disabled?: boolean }) {
  const source = useBackupDraftStore((s) => s.source);
  const caps = useBrowserCapabilities();
  const supported = supportsBackupWorkflow(caps);
  const isReady = source.status === 'selected' && source.folder.permission === 'granted';

  return (
    <Section
      id="source"
      marker={<StepMarker step={1} complete={isReady} />}
      title="Google Takeout folder"
      description="The folder that holds your extracted Takeout downloads. You don’t need to select each part separately."
    >
      {source.status === 'selected' ? (
        <SelectedSource folder={source.folder} disabled={disabled} />
      ) : source.status === 'restoring' ? (
        <Panel className="flex items-center gap-3 px-4 py-3" aria-busy="true">
          <div className="size-8 animate-pulse rounded-md bg-muted" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-36 animate-pulse rounded bg-muted" />
            <div className="h-3 w-52 animate-pulse rounded bg-muted" />
          </div>
          <span className="sr-only">Checking your previously used folder…</span>
        </Panel>
      ) : (
        <PlaceholderPanel>
          <div className="flex size-10 items-center justify-center rounded-lg border bg-surface shadow-panel">
            <FolderSearch aria-hidden className="size-5 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">
              {source.status === 'unavailable' ? `“${source.name}” can’t be found` : 'No Takeout folder selected'}
            </p>
            <p className="max-w-sm text-muted-foreground">
              {source.status === 'unavailable'
                ? 'The folder you used last time may have been moved, renamed or deleted. Select it again.'
                : 'Choose the parent folder, for example one that contains “Takeout”, “Takeout 2” and “Takeout 3”.'}
            </p>
          </div>
          <Button onClick={() => void chooseSource()} disabled={disabled || !supported}>
            <FolderOpen />
            Select Google Takeout Folder
          </Button>
          {!supported && <p className="text-caption text-muted-foreground">Folder selection requires Google Chrome on macOS.</p>}
        </PlaceholderPanel>
      )}
    </Section>
  );
}
