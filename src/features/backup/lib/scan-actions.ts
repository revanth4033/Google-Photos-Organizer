import { toast } from 'sonner';
import { getFolderRelationship, toFileAccessError } from '@/lib/filesystem';
import { heldLockNames, holdLock } from '@/lib/locks';
import { scanResultRepository, sessionRepository } from '@/lib/storage';
import { startScanInWorker, type RunningScan, type ScanOutcome } from '@/services/scan';
import { useBackupDraftStore, useScanStore, useSessionStore } from '@/stores';
import type { ScanProgress, ScanSession } from '@/types';
import { reconnectDestination } from './destination-actions';
import { reconnectSource, refreshSourcePermission } from './source-actions';

/**
 * Scan workflow: pre-flight checks, running the scan in a worker, and
 * recording the session so it survives reloads and shows in Activity.
 * Scanning is read-only; nothing here writes to the source or destination.
 */

/** How often a running scan refreshes its session record (progress, and a heartbeat for browsers without Web Locks). */
const HEARTBEAT_MS = 2000;
/** A `scanning` session not refreshed for this long was cut off (tab closed, crash, reload). */
export const STALE_SCAN_MS = 15_000;
/** Full inventories are kept for this many recent scans; older ones keep their summary only. */
const KEEP_RESULTS_FOR = 5;

export type StartScanProblem =
  | { readonly kind: 'source-permission' | 'destination-permission' }
  | { readonly kind: 'same-folder' }
  | { readonly kind: 'destination-inside-source' }
  | { readonly kind: 'source-inside-output' };

const draft = () => useBackupDraftStore.getState();
const scanStore = () => useScanStore.getState();

let running: RunningScan | null = null;

async function persistSession(session: ScanSession): Promise<void> {
  useSessionStore.getState().upsert(session);
  try {
    await sessionRepository.put(session);
  } catch (error) {
    console.warn('Could not save scan session', error);
  }
}

/** A running scan holds this Web Lock (see lib/locks.ts). */
export const scanLockName = (sessionId: string) => `gpo-scan:${sessionId}`;

/**
 * True for a session that says it is scanning but whose tab is gone. Uses
 * the held locks when the Web Locks API is available, otherwise the heartbeat.
 */
export function isAbandonedScan(session: ScanSession, now: number, heldLocks: ReadonlySet<string> | null): boolean {
  if (session.status !== 'scanning') return false;
  if (heldLocks) return !heldLocks.has(scanLockName(session.id));
  return now - session.updatedAt > STALE_SCAN_MS;
}

/**
 * Startup: a session still marked `scanning` whose tab is gone was closed
 * or reloaded mid-scan. Mark it `interrupted` so the UI can offer to scan again.
 */
export async function recoverInterruptedScans(now: number = Date.now()): Promise<void> {
  try {
    const [sessions, held] = await Promise.all([sessionRepository.list(), heldLockNames()]);
    await Promise.all(
      sessions
        .flatMap((s) => (s.kind === 'scan' && isAbandonedScan(s, now, held) ? [s] : []))
        .map((s) => sessionRepository.put({ ...s, status: 'interrupted', finishedAt: s.updatedAt })),
    );
  } catch (error) {
    console.warn('Could not check for interrupted scans', error);
  }
}

async function ensurePermissions(): Promise<StartScanProblem | null> {
  const { source, destination } = draft();
  if (source.status !== 'selected' || destination.status !== 'selected') return null;
  // requestPermission needs the click's user activation, so ask before any other await.
  if (source.folder.permission !== 'granted' && !(await reconnectSource())) return { kind: 'source-permission' };
  if (destination.folder.permission !== 'granted' && !(await reconnectDestination())) {
    return { kind: 'destination-permission' };
  }
  return null;
}

/**
 * Start a scan. Call from the Start Scan click handler. Resolves when the
 * scan has finished (or immediately with a problem the user must fix first).
 */
export async function startScan(): Promise<StartScanProblem | null> {
  if (running) return null;

  const permissionProblem = await ensurePermissions();
  if (permissionProblem) return permissionProblem;

  const { source, destination } = draft();
  if (source.status !== 'selected' || destination.status !== 'selected') return null;

  const relationship = await getFolderRelationship(source.folder.handle, destination.folder.handle);
  if (relationship === 'same') return { kind: 'same-folder' };
  if (relationship === 'destination-inside-source') return { kind: 'destination-inside-source' };
  if (relationship === 'source-inside-output') return { kind: 'source-inside-output' };

  const createdAt = Date.now();
  let session: ScanSession = {
    id: crypto.randomUUID(),
    kind: 'scan',
    createdAt,
    updatedAt: createdAt,
    finishedAt: null,
    status: 'scanning',
    sourceName: source.folder.name,
    destinationName: destination.folder.name,
    progress: null,
    summary: null,
    years: [],
    hasResults: false,
    errorMessage: null,
  };
  const releaseLock = await holdLock(scanLockName(session.id));
  await persistSession(session);

  toast.dismiss();
  scanStore().begin(session.id, createdAt);
  draft().setStep('scanning');

  let lastHeartbeat = createdAt;
  let lastProgress: ScanProgress | null = null;
  const onProgress = (progress: ScanProgress) => {
    lastProgress = progress;
    scanStore().setProgress(progress);
    const now = Date.now();
    if (now - lastHeartbeat >= HEARTBEAT_MS) {
      lastHeartbeat = now;
      session = { ...session, updatedAt: now, progress };
      void persistSession(session);
    }
  };

  let outcome: ScanOutcome;
  try {
    running = startScanInWorker(source.folder.handle, onProgress);
    outcome = await running.outcome;
  } catch (error) {
    console.error('Could not start the scan', error);
    outcome = { status: 'failed', code: 'unknown', message: 'The scanner could not be started in this browser.' };
  } finally {
    running = null;
  }

  try {
    await finishScan({ ...session, progress: lastProgress }, outcome);
  } finally {
    releaseLock();
  }
  return null;
}

async function finishScan(session: ScanSession, outcome: ScanOutcome): Promise<void> {
  const finishedAt = Date.now();

  if (outcome.status === 'completed') {
    const { result } = outcome;
    let hasResults = true;
    try {
      await scanResultRepository.save(session.id, result);
    } catch (error) {
      hasResults = false;
      console.error('Could not store scan results', error);
      toast.warning('Results could not be saved in browser storage', {
        description: 'They are shown now, but won’t be available after you close this tab.',
      });
    }
    const completed: ScanSession = {
      ...session,
      status: 'completed',
      updatedAt: finishedAt,
      finishedAt,
      summary: result.summary,
      years: result.years,
      hasResults,
    };
    await persistSession(completed);
    scanStore().finish({ result, session: completed });
    draft().setStep('scan-results');
    void pruneStoredResults();
    return;
  }

  if (outcome.status === 'cancelled') {
    await persistSession({ ...session, status: 'cancelled', updatedAt: finishedAt, finishedAt });
    scanStore().finish({});
    draft().setStep('select-sources');
    toast.info('Scan cancelled', { description: 'Nothing in your Takeout folder was changed.' });
    return;
  }

  await persistSession({ ...session, status: 'failed', updatedAt: finishedAt, finishedAt, errorMessage: outcome.message });
  scanStore().finish({ failure: { code: outcome.code, message: outcome.message } });
  draft().setStep('select-sources');
  if (outcome.code === 'permission-denied') await refreshSourcePermission();
  if (outcome.code === 'not-found') {
    const { source } = draft();
    if (source.status === 'selected') draft().setSource({ status: 'unavailable', name: source.folder.name });
  }
}

/** Ask the running scan to stop. */
export function cancelScan(): void {
  if (!running) return;
  scanStore().setCancelling();
  running.cancel();
}

export function isScanRunning(): boolean {
  return running !== null;
}

/** Open a stored scan's results (from the selection step or Activity). */
export async function openScanResults(sessionId: string): Promise<boolean> {
  try {
    const found = useSessionStore.getState().sessions.find((s) => s.id === sessionId) ?? (await sessionRepository.get(sessionId));
    const session = found?.kind === 'scan' ? found : null;
    const result = session?.hasResults ? await scanResultRepository.load(sessionId) : null;
    if (!session || !result) {
      toast.error('These results are no longer stored', { description: 'Scan the folder again to see them.' });
      return false;
    }
    scanStore().showResult(session, result);
    draft().setStep('scan-results');
    return true;
  } catch (error) {
    toast.error('Could not open the scan results', { description: toFileAccessError(error).message });
    return false;
  }
}

export function backToSelection(): void {
  draft().setStep('select-sources');
}

/** Keep full inventories only for the most recent scans, to bound storage use. */
async function pruneStoredResults(): Promise<void> {
  try {
    const sessions = await sessionRepository.list();
    const withResults = sessions.flatMap((s) => (s.kind === 'scan' && s.hasResults ? [s] : []));
    for (const old of withResults.slice(KEEP_RESULTS_FOR)) {
      await scanResultRepository.delete(old.id);
      await persistSession({ ...old, hasResults: false });
    }
  } catch (error) {
    console.warn('Could not prune old scan results', error);
  }
}
