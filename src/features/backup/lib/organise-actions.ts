import { toast } from 'sonner';
import {
  getFolderRelationship,
  listFolderNames,
  queryHandlePermission,
  requestHandlePermission,
  showFolderInPicker,
  toFileAccessError,
} from '@/lib/filesystem';
import { heldLockNames, holdLock } from '@/lib/locks';
import { organiseItemRepository, sessionRepository } from '@/lib/storage';
import {
  BACKUP_ROOT_FOLDER,
  countItems,
  folderKey,
  getYearFolder,
  nameKey,
  planOrganisation,
  plannedFolders,
  startOrganiseInWorker,
  summariseItemYears,
  type ExistingNames,
  type OrganiseOutcome,
  type RunningOrganise,
} from '@/services/organiser';
import { useBackupDraftStore, useOrganiseStore, useScanStore, useSessionStore, type OrganisePreview } from '@/stores';
import type { ConflictPolicy, OrganiseItem, OrganiseProgress, OrganiseSession, ScanResult, VerificationLevel } from '@/types';
import { reconnectDestination } from './destination-actions';
import { reconnectSource } from './source-actions';

/**
 * Organisation workflow (Phase 03): preview, pre-flight checks, running the
 * copy in a worker, and recording the run so it can be resumed after a
 * closed tab and shown in Activity.
 *
 * Writes go only to `<destination>/Google Photos Backup/`. The source is
 * only read. Nothing here deletes anything.
 */

const HEARTBEAT_MS = 2000;
export const STALE_ORGANISE_MS = 15_000;
export const organiseLockName = (sessionId: string) => `gpo-organise:${sessionId}`;

export type StartOrganiseProblem =
  | 'no-scan'
  | 'source-mismatch'
  | 'source-permission'
  | 'destination-permission'
  | 'same-folder'
  | 'destination-inside-source'
  | 'source-inside-output';

const draft = () => useBackupDraftStore.getState();
const organiseStore = () => useOrganiseStore.getState();

let running: RunningOrganise | null = null;

async function persistSession(session: OrganiseSession): Promise<void> {
  useSessionStore.getState().upsert(session);
  try {
    await sessionRepository.put(session);
  } catch (error) {
    console.warn('Could not save organisation session', error);
  }
}

// ── Preview ──────────────────────────────────────────────────────────────────

/** Names already in each destination folder the plan would use. Read-only. */
async function readExistingNames(destination: FileSystemDirectoryHandle, result: ScanResult): Promise<ExistingNames> {
  const existing = new Map<string, Set<string>>();
  for (const segments of plannedFolders(result.media)) {
    const names = await listFolderNames(destination, segments);
    if (names.length > 0) existing.set(folderKey(segments), new Set(names.map(nameKey)));
  }
  return existing;
}

async function hasBackupFolder(destination: FileSystemDirectoryHandle): Promise<boolean> {
  return (await listFolderNames(destination, [])).some((name) => nameKey(name) === nameKey(BACKUP_ROOT_FOLDER));
}

/** Build the Organise screen's summary from the scan inventory and (if readable) the destination. */
export async function refreshOrganisePreview(): Promise<void> {
  const { result, resultSession } = useScanStore.getState();
  const { destination } = draft();
  if (!result || !resultSession) {
    organiseStore().setPreview(null);
    return;
  }
  organiseStore().setPreview(organiseStore().preview, true);

  const plan = planOrganisation('preview', result.media, new Map());
  const counts = countItems(plan);
  const years = summariseItemYears(plan);
  const base = {
    scanSessionId: resultSession.id,
    sourceName: resultSession.sourceName,
    destinationName: destination.status === 'selected' ? destination.folder.name : resultSession.destinationName,
    totalFiles: counts.totalFiles,
    totalBytes: counts.totalBytes,
    imageCount: plan.filter((i) => i.kind === 'image').length,
    videoCount: plan.filter((i) => i.kind === 'video').length,
    years,
    yearFolders: years.map((y) => getYearFolder(y.year)),
  };

  let preview: OrganisePreview;
  if (destination.status !== 'selected') {
    preview = { ...base, destination: { status: 'unknown', reason: 'Choose a destination folder first.' } };
  } else if (destination.folder.permission !== 'granted') {
    preview = { ...base, destination: { status: 'unknown', reason: 'Allow access to the destination folder to check what is already there.' } };
  } else {
    try {
      const handle = destination.folder.handle;
      const existing = await readExistingNames(handle, result);
      const existingFiles = [...existing.values()].reduce((n, set) => n + set.size, 0);
      const nameConflicts = planOrganisation('preview', result.media, existing).filter((i) => i.existedInDestination).length;
      preview = { ...base, destination: { status: 'checked', hasBackupFolder: await hasBackupFolder(handle), existingFiles, nameConflicts } };
    } catch (error) {
      preview = { ...base, destination: { status: 'unknown', reason: toFileAccessError(error).message } };
    }
  }
  organiseStore().setPreview(preview);
}

export function openOrganiseSetup(): void {
  draft().setStep('organise-setup');
  void refreshOrganisePreview();
}

// ── Running ──────────────────────────────────────────────────────────────────

async function ensureSessionPermissions(session: OrganiseSession): Promise<StartOrganiseProblem | null> {
  try {
    if ((await requestHandlePermission(session.sourceHandle, 'read')) !== 'granted') return 'source-permission';
    if ((await requestHandlePermission(session.destinationHandle, 'readwrite')) !== 'granted') return 'destination-permission';
  } catch (error) {
    toast.error('Could not reconnect the folders', { description: toFileAccessError(error).message });
    return 'source-permission';
  }
  return null;
}

/**
 * Start organising the scan currently on screen. Call from the confirmation
 * click (permission prompts need the click's user activation).
 */
export async function startOrganising(options: {
  verification: VerificationLevel;
  conflictPolicy: ConflictPolicy;
}): Promise<StartOrganiseProblem | null> {
  if (running) return null;
  const { result, resultSession } = useScanStore.getState();
  if (!result || !resultSession) return 'no-scan';

  let { source, destination } = draft();
  if (source.status !== 'selected' || destination.status !== 'selected') return 'no-scan';
  if (source.folder.permission !== 'granted' && !(await reconnectSource())) return 'source-permission';
  if (destination.folder.permission !== 'granted' && !(await reconnectDestination())) return 'destination-permission';
  ({ source, destination } = draft());
  if (source.status !== 'selected' || destination.status !== 'selected') return 'no-scan';
  if (source.folder.name !== resultSession.sourceName) return 'source-mismatch';

  const relationship = await getFolderRelationship(source.folder.handle, destination.folder.handle);
  if (relationship === 'same') return 'same-folder';
  if (relationship !== 'separate') return relationship;

  const sessionId = crypto.randomUUID();
  const existing = await readExistingNames(destination.folder.handle, result);
  const items = planOrganisation(sessionId, result.media, existing);
  const createdAt = Date.now();
  const session: OrganiseSession = {
    id: sessionId,
    kind: 'organise',
    scanSessionId: resultSession.id,
    createdAt,
    updatedAt: createdAt,
    finishedAt: null,
    status: 'running',
    sourceName: source.folder.name,
    destinationName: destination.folder.name,
    sourceHandle: source.folder.handle,
    destinationHandle: destination.folder.handle,
    verification: options.verification,
    conflictPolicy: options.conflictPolicy,
    counts: countItems(items),
    years: [],
    stopReason: null,
    errorMessage: null,
  };

  // The plan is stored before anything is written, so every file's intended name is known if the tab closes.
  await organiseItemRepository.saveAll(items);
  await persistSession(session);
  await run(session);
  return null;
}

/** Resume a stopped, interrupted or cancelled run, or retry its failed files. Call from a click. */
export async function resumeOrganising(sessionId: string): Promise<StartOrganiseProblem | null> {
  if (running) return null;
  const found = useSessionStore.getState().sessions.find((s) => s.id === sessionId) ?? (await sessionRepository.get(sessionId));
  if (found?.kind !== 'organise') return 'no-scan';
  const problem = await ensureSessionPermissions(found);
  if (problem) {
    toast.warning(problem === 'source-permission' ? 'The Takeout folder needs permission' : 'The destination folder needs permission', {
      description: 'Allow access when Chrome asks, then try again.',
    });
    return problem;
  }
  await run({ ...found, status: 'running', finishedAt: null, stopReason: null, errorMessage: null, updatedAt: Date.now() });
  return null;
}

async function run(initial: OrganiseSession): Promise<void> {
  let session = initial;
  const releaseLock = await holdLock(organiseLockName(session.id));
  await persistSession(session);
  toast.dismiss();
  organiseStore().begin(session.id);
  draft().setStep('organising');

  let lastHeartbeat = Date.now();
  const onProgress = (progress: OrganiseProgress) => {
    organiseStore().setProgress(progress);
    const now = Date.now();
    if (now - lastHeartbeat >= HEARTBEAT_MS) {
      lastHeartbeat = now;
      session = { ...session, updatedAt: now, counts: stripProgress(progress) };
      void persistSession(session);
    }
  };

  let outcome: OrganiseOutcome;
  try {
    running = startOrganiseInWorker(
      {
        sessionId: session.id,
        source: session.sourceHandle,
        destination: session.destinationHandle,
        verification: session.verification,
        conflictPolicy: session.conflictPolicy,
      },
      onProgress,
    );
    outcome = await running.outcome;
  } catch (error) {
    console.error('Could not start organising', error);
    outcome = { status: 'failed', message: 'The copy engine could not be started in this browser.' };
  } finally {
    running = null;
  }

  try {
    await finish(session, outcome);
  } finally {
    releaseLock();
  }
}

function stripProgress(progress: OrganiseProgress): OrganiseSession['counts'] {
  const { totalFiles, totalBytes, copiedFiles, copiedImages, copiedVideos, copiedBytes, skippedFiles, failedFiles, pendingFiles, renamedFiles } = progress;
  return { totalFiles, totalBytes, copiedFiles, copiedImages, copiedVideos, copiedBytes, skippedFiles, failedFiles, pendingFiles, renamedFiles };
}

async function finish(session: OrganiseSession, outcome: OrganiseOutcome): Promise<void> {
  const finishedAt = Date.now();
  // The per-file records written by the worker are the source of truth.
  const items = await organiseItemRepository.list(session.id).catch((): OrganiseItem[] => []);
  const counts = items.length > 0 ? countItems(items) : outcome.status === 'failed' ? session.counts : outcome.counts;
  const years = items.length > 0 ? summariseItemYears(items, true) : outcome.status === 'failed' ? session.years : outcome.years;

  let next: OrganiseSession;
  switch (outcome.status) {
    case 'finished':
      next = { ...session, status: counts.failedFiles > 0 ? 'completed-with-errors' : 'completed', finishedAt };
      break;
    case 'cancelled':
      next = { ...session, status: 'cancelled', finishedAt };
      break;
    case 'stopped':
      next = { ...session, status: 'stopped', stopReason: outcome.reason, errorMessage: outcome.message, finishedAt };
      break;
    case 'failed':
      next = { ...session, status: 'stopped', stopReason: 'unknown', errorMessage: outcome.message, finishedAt };
      break;
  }
  next = { ...next, counts, years, updatedAt: finishedAt };
  await persistSession(next);
  organiseStore().finish({ session: next, items });
  draft().setStep('organise-complete');

  if (outcome.status === 'cancelled') toast.info('Organising cancelled', { description: 'Files already copied were kept. You can resume later.' });
  if (next.stopReason === 'destination-permission') await refreshDestinationPermission();
}

async function refreshDestinationPermission(): Promise<void> {
  const { destination } = draft();
  if (destination.status !== 'selected') return;
  try {
    draft().updateDestinationFolder({ permission: await queryHandlePermission(destination.folder.handle, 'readwrite') });
  } catch {
    draft().updateDestinationFolder({ permission: 'prompt' });
  }
}

export function cancelOrganising(): void {
  if (!running) return;
  organiseStore().setCancelling();
  running.cancel();
}

// ── History, recovery, details ───────────────────────────────────────────────

/** True for a run that says it is running but whose tab is gone (lock released, or stale heartbeat without Web Locks). */
export function isAbandonedOrganise(session: OrganiseSession, now: number, heldLocks: ReadonlySet<string> | null): boolean {
  if (session.status !== 'running') return false;
  if (heldLocks) return !heldLocks.has(organiseLockName(session.id));
  return now - session.updatedAt > STALE_ORGANISE_MS;
}

/** Startup: runs cut off by a closed or crashed tab become `interrupted` (resumable). Their per-file records are intact. */
export async function recoverInterruptedOrganise(now: number = Date.now()): Promise<void> {
  try {
    const [sessions, held] = await Promise.all([sessionRepository.list(), heldLockNames()]);
    for (const s of sessions) {
      if (s.kind !== 'organise' || !isAbandonedOrganise(s, now, held)) continue;
      const items = await organiseItemRepository.list(s.id);
      await sessionRepository.put({
        ...s,
        status: 'interrupted',
        finishedAt: s.updatedAt,
        counts: items.length > 0 ? countItems(items) : s.counts,
        years: items.length > 0 ? summariseItemYears(items, true) : s.years,
      });
    }
  } catch (error) {
    console.warn('Could not check for interrupted organisation runs', error);
  }
}

/** Open a run's completion screen with its per-file details (from New Backup or Activity). */
export async function openOrganiseDetails(sessionId: string): Promise<boolean> {
  try {
    const found = useSessionStore.getState().sessions.find((s) => s.id === sessionId) ?? (await sessionRepository.get(sessionId));
    if (found?.kind !== 'organise') {
      toast.error('This organisation run could not be found');
      return false;
    }
    const items = await organiseItemRepository.list(sessionId);
    organiseStore().showView({ session: found, items });
    draft().setStep('organise-complete');
    return true;
  } catch (error) {
    toast.error('Could not open the organisation details', { description: toFileAccessError(error).message });
    return false;
  }
}

/** Show the output folder in the system folder picker (the closest a browser can get to "open in Finder"). */
export async function browseBackupFolder(session: OrganiseSession): Promise<void> {
  try {
    if ((await requestHandlePermission(session.destinationHandle, 'read')) !== 'granted') return;
    const root = await session.destinationHandle.getDirectoryHandle(BACKUP_ROOT_FOLDER).catch(() => session.destinationHandle);
    if (!(await showFolderInPicker(root))) toast.info('This browser can’t open folders. Open it in Finder instead.');
  } catch (error) {
    toast.error('Could not open the folder', { description: toFileAccessError(error).message });
  }
}

export function isOrganiseRunning(): boolean {
  return running !== null;
}
