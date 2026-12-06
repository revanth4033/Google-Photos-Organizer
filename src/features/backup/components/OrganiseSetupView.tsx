import { ArrowLeft, CircleAlert, Copy, Folder, FolderOpen, FolderSearch, Info, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Section } from '@/components/layout/Section';
import { Panel } from '@/components/shared/Panel';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { toFileAccessError } from '@/lib/filesystem';
import { cn, formatBytes, formatCount } from '@/lib/utils';
import { BACKUP_ROOT_FOLDER, getMediaFolder, getYearFolder } from '@/services/organiser';
import { useBackupDraftStore, useOrganiseStore, type OrganisePreview } from '@/stores';
import type { ConflictPolicy, VerificationLevel } from '@/types';
import { reconnectDestination } from '../lib/destination-actions';
import { refreshOrganisePreview, startOrganising, type StartOrganiseProblem } from '../lib/organise-actions';
import { YearTable } from './YearTable';

const PROBLEMS: Record<StartOrganiseProblem, { title: string; body: string }> = {
  'no-scan': { title: 'Nothing to organise', body: 'Scan your Takeout folder first, then continue from the results.' },
  'source-mismatch': {
    title: 'The selected Takeout folder has changed',
    body: 'The folder selected now is not the one that was scanned. Go back and scan it again before organising.',
  },
  'source-permission': { title: 'The Takeout folder needs permission', body: 'Allow read access when Chrome asks, then try again.' },
  'destination-permission': {
    title: 'The destination folder needs permission',
    body: 'Allow access to the destination when Chrome asks, then try again.',
  },
  'same-folder': { title: 'Choose a different destination', body: 'The destination is the same folder as your Takeout folder.' },
  'destination-inside-source': {
    title: 'Choose a destination outside the Takeout folder',
    body: 'The destination is inside your Takeout folder. The backup must be created somewhere else.',
  },
  'source-inside-output': {
    title: 'The Takeout folder is inside the output folder',
    body: 'Copying would write into your Takeout folder. Choose a different destination.',
  },
};

function Choice<T extends string>({
  name,
  value,
  current,
  onChange,
  title,
  description,
}: {
  name: string;
  value: T;
  current: T;
  onChange: (value: T) => void;
  title: string;
  description: ReactNode;
}) {
  const id = `${name}-${value}`;
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex cursor-pointer gap-3 rounded-lg border bg-surface px-4 py-3 transition-colors hover:bg-accent/40',
        current === value && 'border-brand/50 bg-brand-subtle/40',
      )}
    >
      <input
        id={id}
        type="radio"
        name={name}
        value={value}
        checked={current === value}
        onChange={() => onChange(value)}
        className="mt-1 size-4 shrink-0 accent-[var(--brand)]"
      />
      <span className="space-y-0.5">
        <span className="block font-medium">{title}</span>
        <span className="block text-caption text-muted-foreground">{description}</span>
      </span>
    </label>
  );
}

function OutputTree({ preview }: { preview: OrganisePreview }) {
  // Oldest year first, Unknown Date last — the order Finder shows them in.
  const folders = [...preview.years].sort((a, b) => (a.year === null ? 1 : b.year === null ? -1 : a.year - b.year));
  return (
    <ul className="font-mono text-[12.5px] leading-6" aria-label="Folders that will be created">
      <li className="flex items-center gap-2 text-muted-foreground">
        <Folder aria-hidden className="size-3.5 shrink-0" />
        <span className="truncate">{preview.destinationName}/</span>
      </li>
      <li className="flex items-center gap-2 pl-[18px]">
        <FolderOpen aria-hidden className="size-3.5 shrink-0 text-brand" />
        {BACKUP_ROOT_FOLDER}/
      </li>
      {folders.map((year) => {
        const kinds = [year.imageCount > 0 ? getMediaFolder('image') : null, year.videoCount > 0 ? getMediaFolder('video') : null];
        return (
          <li key={year.year ?? 'unknown'} className="flex items-center gap-2 pl-[36px]">
            <Folder aria-hidden className="size-3.5 shrink-0 text-subtle-foreground" />
            {getYearFolder(year.year)}/
            <span className="font-sans text-caption text-muted-foreground">{kinds.filter(Boolean).join(', ')}</span>
          </li>
        );
      })}
    </ul>
  );
}

function DestinationNotice({ preview }: { preview: OrganisePreview }) {
  const destination = useBackupDraftStore((s) => s.destination);
  const { destination: check } = preview;

  if (check.status === 'unknown') {
    return (
      <Alert variant="warning">
        <CircleAlert />
        <AlertTitle>The destination hasn’t been checked yet</AlertTitle>
        <AlertDescription>
          <p>{check.reason}</p>
          {destination.status === 'selected' && destination.folder.permission !== 'granted' && (
            <Button
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() =>
                void reconnectDestination().then(async (ok) => {
                  if (ok) await refreshOrganisePreview();
                })
              }
            >
              <KeyRound />
              Allow access
            </Button>
          )}
        </AlertDescription>
      </Alert>
    );
  }
  if (!check.hasBackupFolder) {
    return (
      <p className="flex items-start gap-2 text-caption text-muted-foreground">
        <ShieldCheck aria-hidden className="mt-px size-3.5 shrink-0 text-success" />
        The destination has no “{BACKUP_ROOT_FOLDER}” folder yet. It will be created, with only the year folders listed above.
      </p>
    );
  }
  return (
    <Alert variant="info">
      <Info />
      <AlertTitle>This destination already has a “{BACKUP_ROOT_FOLDER}” folder</AlertTitle>
      <AlertDescription>
        <p>
          {formatCount(check.existingFiles)} existing {check.existingFiles === 1 ? 'file is' : 'files are'} in the folders this
          backup uses. Nothing will be overwritten or deleted.
          {check.nameConflicts > 0 &&
            ` ${formatCount(check.nameConflicts)} of your files have a name that is already taken there; see “Files with the same name” below.`}
        </p>
      </AlertDescription>
    </Alert>
  );
}

export function OrganiseSetupView({ onBack }: { onBack: () => void }) {
  const preview = useOrganiseStore((s) => s.preview);
  const loading = useOrganiseStore((s) => s.previewLoading);
  const [verification, setVerification] = useState<VerificationLevel>('size');
  const [conflictPolicy, setConflictPolicy] = useState<ConflictPolicy>('keep-both');
  const [problem, setProblem] = useState<StartOrganiseProblem | null>(null);
  const [starting, setStarting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function start() {
    setStarting(true);
    setProblem(null);
    setFailure(null);
    try {
      setProblem(await startOrganising({ verification, conflictPolicy }));
    } catch (error) {
      console.error('Could not start organising', error);
      setFailure(toFileAccessError(error).message);
    } finally {
      setStarting(false);
    }
  }

  if (!preview) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground" aria-busy="true">
        <Loader2 className="size-4 animate-spin" />
        Preparing the organisation summary…
      </div>
    );
  }

  const conflicts = preview.destination.status === 'checked' ? preview.destination.nameConflicts : 0;

  return (
    <div className="space-y-section">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-[min(100%,24rem)] flex-1 space-y-0.5">
          <h2 className="text-title">Organise into year folders</h2>
          <p className="text-muted-foreground">
            Copies your photos and videos into a clean folder structure. Your Takeout folder is only read, never changed.
          </p>
        </div>
        <Button variant="outline" onClick={onBack} disabled={starting}>
          <ArrowLeft />
          Back to review
        </Button>
      </div>

      <div className="grid gap-stack md:grid-cols-2">
        <Panel className="space-y-3 p-5">
          <p className="flex items-center gap-2 text-caption font-medium tracking-wide text-muted-foreground uppercase">
            <FolderSearch aria-hidden className="size-3.5" /> Source
          </p>
          <p className="truncate text-heading" title={preview.sourceName}>
            {preview.sourceName}
          </p>
          <dl className="grid grid-cols-2 gap-2 text-caption">
            <div>
              <dt className="text-muted-foreground">Files to copy</dt>
              <dd className="text-heading tabular-nums">{formatCount(preview.totalFiles)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Total size</dt>
              <dd className="text-heading tabular-nums">{formatBytes(preview.totalBytes)}</dd>
            </div>
          </dl>
          <p className="text-caption text-muted-foreground">
            {formatCount(preview.imageCount)} images and {formatCount(preview.videoCount)} videos. Metadata (JSON) and system
            files are not copied.
          </p>
        </Panel>
        <Panel className="space-y-3 p-5">
          <p className="flex items-center gap-2 text-caption font-medium tracking-wide text-muted-foreground uppercase">
            <Folder aria-hidden className="size-3.5" /> Destination
          </p>
          <OutputTree preview={preview} />
        </Panel>
      </div>

      <DestinationNotice preview={preview} />
      {loading && <p className="text-caption text-muted-foreground">Checking the destination…</p>}

      <Section id="organise-summary" title="Organisation summary" description="Each file goes into the year it was taken (your Mac’s time zone), as resolved by the scan.">
        <YearTable years={preview.years} emptyText="There are no photos or videos to organise." />
      </Section>

      <Section id="organise-options" title="Options">
        <fieldset className="space-y-2">
          <legend className="mb-2 font-medium">Verification</legend>
          <Choice
            name="verification"
            value="size"
            current={verification}
            onChange={setVerification}
            title="Standard (recommended)"
            description="After each copy, confirm the file exists and has exactly the original’s size. Fast."
          />
          <Choice
            name="verification"
            value="checksum"
            current={verification}
            onChange={setVerification}
            title="Thorough: compare SHA-256 checksums"
            description="Also hashes every original while copying and re-reads every copy to compare. Detects silent corruption, but reads your library twice, so it takes noticeably longer."
          />
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="mb-2 font-medium">Files with the same name</legend>
          <Choice
            name="conflict"
            value="keep-both"
            current={conflictPolicy}
            onChange={setConflictPolicy}
            title="Keep both (recommended)"
            description={
              <>
                The new copy is saved with a number, e.g. <span className="font-mono">IMG_1234 (1).jpg</span>. Nothing is ever
                overwritten.
              </>
            }
          />
          <Choice
            name="conflict"
            value="skip-if-identical"
            current={conflictPolicy}
            onChange={setConflictPolicy}
            title="Skip only if the content is identical"
            description="If a file with the same name is already in the destination and its content is byte-for-byte the same (SHA-256), don’t copy it again. Different content is kept as a numbered copy. Useful when re-running into an existing backup."
          />
          {conflicts === 0 && (
            <p className="text-caption text-muted-foreground">No names are taken in the destination right now, so this applies only to files that appear later.</p>
          )}
        </fieldset>
      </Section>

      {problem && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>{PROBLEMS[problem].title}</AlertTitle>
          <AlertDescription>
            <p>{PROBLEMS[problem].body}</p>
          </AlertDescription>
        </Alert>
      )}
      {failure && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>Organising could not start</AlertTitle>
          <AlertDescription>
            <p>{failure}</p>
          </AlertDescription>
        </Alert>
      )}

      <div className="sticky bottom-4 z-10">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-surface/95 py-2.5 pr-2.5 pl-4 shadow-overlay backdrop-blur">
          <p className="min-w-0 truncate text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">{formatCount(preview.totalFiles)} files</span> ·{' '}
            {formatBytes(preview.totalBytes)} → {preview.destinationName}/{BACKUP_ROOT_FOLDER}
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button className="ml-auto" disabled={starting || preview.totalFiles === 0 || preview.destination.status !== 'checked'}>
                {starting ? <Loader2 className="animate-spin" /> : <Copy />}
                {starting ? 'Starting…' : 'Start Organising'}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Copy {formatCount(preview.totalFiles)} files?</AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="space-y-2">
                    <p>
                      {formatBytes(preview.totalBytes)} of photos and videos will be <strong className="text-foreground">copied</strong> into{' '}
                      <span className="font-mono text-foreground">
                        {preview.destinationName}/{BACKUP_ROOT_FOLDER}
                      </span>
                      .
                    </p>
                    <ul className="list-inside list-disc space-y-1">
                      <li>Your Takeout folder “{preview.sourceName}” is left untouched.</li>
                      <li>Existing files in the destination are never overwritten or deleted.</li>
                      <li>Keep this tab open. If it closes, files already copied are kept and you can resume.</li>
                    </ul>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => void start()}>
                  <Copy className="size-4" />
                  Start Organising
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </div>
  );
}
