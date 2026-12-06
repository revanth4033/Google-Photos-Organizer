import { ChevronRight, Folder, FolderOpen, Info, KeyRound, TriangleAlert } from 'lucide-react';
import { Section } from '@/components/layout/Section';
import { Panel, PlaceholderPanel } from '@/components/shared/Panel';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useBrowserCapabilities } from '@/hooks/use-browser-capabilities';
import { supportsBackupWorkflow } from '@/lib/browser-support';
import { BACKUP_ROOT_FOLDER } from '@/services/organiser';
import { useBackupDraftStore } from '@/stores';
import type { DestinationFolder, HandlePermission } from '@/types';
import { chooseDestination, reconnectDestination } from '../lib/destination-actions';
import { StepMarker } from './StepMarker';

const PERMISSION_BADGES: Record<HandlePermission, { label: string; variant: 'success' | 'warning' | 'danger' }> = {
  granted: { label: 'Access granted', variant: 'success' },
  prompt: { label: 'Needs permission', variant: 'warning' },
  denied: { label: 'Access denied', variant: 'danger' },
};

function OutputPath({ folderName }: { folderName: string }) {
  return (
    <p className="flex min-w-0 items-center gap-1 font-mono text-caption text-muted-foreground" aria-label="Output location">
      <span className="truncate">{folderName}</span>
      <ChevronRight aria-hidden className="size-3 shrink-0" />
      <span className="shrink-0 text-foreground">{BACKUP_ROOT_FOLDER}</span>
    </p>
  );
}

function SelectedFolder({ folder, disabled }: { folder: DestinationFolder; disabled?: boolean }) {
  const badge = PERMISSION_BADGES[folder.permission];

  return (
    <div className="space-y-3">
      <Panel className="flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-brand-subtle">
          <Folder aria-hidden className="size-4 text-brand" />
        </div>
        <div className="min-w-[min(100%-2.75rem,16rem)] flex-1 space-y-0.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <p className="truncate font-medium" title={folder.name}>
              {folder.name}
            </p>
            <Badge variant={badge.variant}>
              {badge.label}
            </Badge>
          </div>
          <OutputPath folderName={folder.name} />
        </div>
        <div className="flex items-center gap-2">
          {folder.permission === 'prompt' && (
            <Button size="sm" onClick={() => void reconnectDestination()} disabled={disabled}>
              <KeyRound />
              Allow access
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => void chooseDestination()} disabled={disabled}>
            Change…
          </Button>
        </div>
      </Panel>

      {folder.permission === 'prompt' && (
        <p className="text-caption text-muted-foreground">
          Chrome asks again for permission each time the app is reopened, unless you choose “Allow on every visit”.
        </p>
      )}

      {folder.inspection?.isNamedLikeBackupRoot && (
        <Alert variant="warning">
          <TriangleAlert />
          <AlertTitle>This folder is already named “{BACKUP_ROOT_FOLDER}”</AlertTitle>
          <AlertDescription>
            <p>
              Files would be placed in a nested folder with the same name. To add to this library, choose the folder
              that contains it instead.
            </p>
          </AlertDescription>
        </Alert>
      )}

      {folder.inspection?.hasExistingBackupFolder && (
        <Alert variant="info">
          <Info />
          <AlertTitle>An existing backup was found here</AlertTitle>
          <AlertDescription>
            <p>New files will be added to the existing “{BACKUP_ROOT_FOLDER}” folder. Existing files are never overwritten.</p>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}

export function DestinationSelection({ disabled }: { disabled?: boolean }) {
  const destination = useBackupDraftStore((s) => s.destination);
  const caps = useBrowserCapabilities();
  const supported = supportsBackupWorkflow(caps);
  const isReady = destination.status === 'selected' && destination.folder.permission === 'granted';

  return (
    <Section
      id="destination"
      marker={<StepMarker step={2} complete={isReady} />}
      title="Destination folder"
      description={
        <>
          A separate folder for the organised library. A{' '}
          <span className="font-medium text-foreground">{BACKUP_ROOT_FOLDER}</span> folder will be created inside it when
          you organise (not during the scan).
        </>
      }
    >
      {destination.status === 'selected' ? (
        <SelectedFolder folder={destination.folder} disabled={disabled} />
      ) : destination.status === 'restoring' ? (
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
            <FolderOpen aria-hidden className="size-5 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">
              {destination.status === 'unavailable' ? `“${destination.name}” can’t be found` : 'No destination selected'}
            </p>
            <p className="max-w-sm text-muted-foreground">
              {destination.status === 'unavailable'
                ? 'The folder you used last time may have been moved, renamed or deleted. Choose it again.'
                : 'Pick a folder on your Mac or an external drive with enough free space for your whole library.'}
            </p>
          </div>
          <Button onClick={() => void chooseDestination()} disabled={disabled || !supported}>
            <FolderOpen />
            Choose folder…
          </Button>
          {!supported && (
            <p className="text-caption text-muted-foreground">Folder selection requires Google Chrome on macOS.</p>
          )}
        </PlaceholderPanel>
      )}
      {supported && (
        <p className="text-caption text-muted-foreground">
          For your privacy, browsers show only the folder’s name, not its full path.
        </p>
      )}
    </Section>
  );
}
