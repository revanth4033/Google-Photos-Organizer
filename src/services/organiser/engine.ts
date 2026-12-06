import { throwIfAborted } from '@/lib/filesystem/source-walker';
import {
  checksumChunked,
  copyChunked,
  CopyStageError,
  DestinationFolders,
  findExistingFile,
  removeOwnEmptyFile,
  SourceResolver,
  statDestination,
  type ChunkReadable,
  type DestinationDirectoryLike,
  type DestinationFileLike,
  type SourceDirectoryLike,
} from '@/lib/filesystem/organise-io';
import type {
  ConflictPolicy,
  OrganiseItem,
  OrganisePhase,
  OrganiseProgress,
  OrganiseStopReason,
  VerificationLevel,
} from '@/types';
import { getMediaFolder, getYearFolder } from './layout';
import { nameKey, withCounter } from './naming';
import { folderKey } from './plan';
import { countItems } from './summary';

/**
 * Executes a plan: copies each pending file, verifies it, and records the
 * result per file through `store` BEFORE moving on, so a closed tab never
 * loses track of what was done.
 *
 * Safety rules:
 * - The source is only read.
 * - An existing destination file is never overwritten. The only file this
 *   engine ever deletes is an EMPTY placeholder it created itself in the
 *   same attempt (`getFileHandle({create:true})` creates one before the data
 *   is committed); files with content are always left in place.
 * - A file counts as copied only after the write was committed and verified.
 *
 * Resuming: an item left in `copying` (tab closed mid-copy) is reconciled
 * against what is on disk — a committed copy of the right size is verified
 * rather than copied again; an empty placeholder is reused; anything else
 * makes the copy go to a new, free name.
 */

export interface OrganiseItemStore {
  /** Persist one item. Must be durable when the promise resolves. */
  save(item: OrganiseItem): Promise<void>;
}

export interface OrganiseRunOptions {
  readonly source: SourceDirectoryLike;
  readonly destination: DestinationDirectoryLike;
  readonly items: readonly OrganiseItem[];
  readonly store: OrganiseItemStore;
  readonly verification: VerificationLevel;
  readonly conflictPolicy: ConflictPolicy;
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: OrganiseProgress) => void;
  readonly progressIntervalMs?: number;
  /** Files copied at the same time. */
  readonly concurrency?: number;
  readonly chunkBytes?: number;
  readonly now?: () => number;
}

export type OrganiseRunOutcome =
  | { readonly status: 'finished'; readonly items: readonly OrganiseItem[] }
  | { readonly status: 'cancelled'; readonly items: readonly OrganiseItem[] }
  | {
      readonly status: 'stopped';
      readonly reason: OrganiseStopReason;
      readonly message: string;
      readonly items: readonly OrganiseItem[];
    };

/** A per-file failure that isn't an I/O error (verification, changed source). */
export class ItemError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ItemError';
    this.code = code;
  }
}

/** Skip-if-identical checks `name (1)` … `name (n)` up to this counter, stopping after a run of missing numbers. */
const IDENTICAL_SEARCH_LIMIT = 100;
const IDENTICAL_SEARCH_GAP = 3;
/** After this many destination write failures in a row, stop instead of failing every remaining file. */
const DESTINATION_FAILURE_LIMIT = 10;
/** ETA is shown only after this much time and progress, so early noise doesn't produce wild estimates. */
const ETA_MIN_ELAPSED_MS = 3000;
const ETA_MIN_FRACTION = 0.01;

const STOP_MESSAGES: Record<OrganiseStopReason, string> = {
  'source-permission': 'Access to the Takeout folder was lost. Reconnect it and resume.',
  'destination-permission': 'Access to the destination folder was lost. Reconnect it and resume.',
  'no-space': 'The destination drive is full. Free up space, then resume.',
  'destination-error': 'Files could not be written to the destination folder. Check that it is still available, then resume.',
  unknown: 'Organising stopped unexpectedly. You can resume.',
};

function stopReasonFor(error: CopyStageError): OrganiseStopReason | null {
  if (error.side === 'source') return error.code === 'permission-denied' ? 'source-permission' : null;
  if (error.code === 'permission-denied' || error.code === 'security') return 'destination-permission';
  if (error.code === 'no-space') return 'no-space';
  return null;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export async function runOrganisation(options: OrganiseRunOptions): Promise<OrganiseRunOutcome> {
  const { source, destination, store, verification, conflictPolicy, signal, onProgress } = options;
  const { progressIntervalMs = 150, concurrency = 3, chunkBytes } = options;
  const now = options.now ?? Date.now;
  const startedAt = now();

  const items = [...options.items].sort((a, b) => a.index - b.index);
  const sources = new SourceResolver(source);
  const folders = new DestinationFolders(destination);

  // Names claimed by this plan, per destination folder, so a renamed copy never takes another item's name.
  const reserved = new Map<string, Set<string>>();
  for (const item of items) {
    const key = folderKey(item.targetFolder);
    const set = reserved.get(key) ?? new Set<string>();
    set.add(nameKey(item.targetName));
    reserved.set(key, set);
  }

  // Assigned inside the per-file closures, so declared with a cast to stop TS narrowing it to `null`.
  let stop = null as { reason: OrganiseStopReason; message: string } | null;
  let consecutiveDestinationFailures = 0;
  let phase: OrganisePhase = 'copying';
  let runCompletedBytes = 0;
  const inFlight = new Map<number, { bytes: number; label: string; folder: string }>();
  let lastStarted: { label: string; folder: string } | null = null;

  async function update(position: number, patch: Partial<OrganiseItem>): Promise<OrganiseItem> {
    const current = items[position];
    if (!current) throw new Error(`No item at ${position}`);
    const next: OrganiseItem = { ...current, ...patch, updatedAt: now() };
    items[position] = next;
    await store.save(next);
    return next;
  }

  let lastEmit = 0;
  function emit(force = false): void {
    if (!onProgress) return;
    const time = now();
    if (!force && time - lastEmit < progressIntervalMs) return;
    lastEmit = time;
    const counts = countItems(items);
    let skippedBytes = 0;
    let failedBytes = 0;
    for (const item of items) {
      if (item.status === 'skipped') skippedBytes += item.size;
      else if (item.status === 'failed') failedBytes += item.size;
    }
    let inFlightBytes = 0;
    for (const f of inFlight.values()) inFlightBytes += f.bytes;
    const bytesDone = counts.copiedBytes + skippedBytes + inFlightBytes;
    const elapsedMs = time - startedAt;
    const remainingBytes = Math.max(0, counts.totalBytes - counts.copiedBytes - skippedBytes - failedBytes - inFlightBytes);
    const rate = runCompletedBytes / Math.max(1, elapsedMs);
    const reliable =
      phase === 'copying' &&
      elapsedMs >= ETA_MIN_ELAPSED_MS &&
      counts.totalBytes > 0 &&
      runCompletedBytes / counts.totalBytes >= ETA_MIN_FRACTION &&
      rate > 0;
    const current = [...inFlight.values()].pop() ?? lastStarted;
    onProgress({
      ...counts,
      phase,
      bytesDone,
      currentFile: phase === 'copying' ? (current?.label ?? null) : null,
      currentFolder: phase === 'copying' ? (current?.folder ?? null) : null,
      elapsedMs,
      etaMs: reliable ? Math.round(remainingBytes / rate) : null,
    });
  }

  /** Pick a free name for a copy whose planned name turned out to be taken. */
  async function freeName(folder: DestinationDirectoryLike, item: OrganiseItem): Promise<string> {
    const names = reserved.get(folderKey(item.targetFolder)) ?? new Set<string>();
    for (let counter = 1; ; counter += 1) {
      const candidate = withCounter(item.name, counter);
      const key = nameKey(candidate);
      if (names.has(key)) continue;
      names.add(key); // claim before awaiting, so concurrent copies never pick the same name
      if (!(await findExistingFile(folder, candidate))) return candidate;
    }
  }

  async function verifyWritten(handle: DestinationFileLike, size: number, sourceChecksum: string | null): Promise<string | null> {
    const written = await statDestination(handle, signal);
    if (written.size !== size) {
      throw new ItemError(
        'size-mismatch',
        `The copy has ${written.size} bytes but the original has ${size}. The copy was left in place; retrying writes a new copy under a different name.`,
      );
    }
    if (sourceChecksum === null) return null;
    const destinationChecksum = await checksumChunked(written, 'destination', { signal, chunkBytes });
    if (destinationChecksum !== sourceChecksum) {
      throw new ItemError(
        'checksum-mismatch',
        'The copy’s content does not match the original. The copy was left in place; retrying writes a new copy under a different name.',
      );
    }
    return destinationChecksum;
  }

  /**
   * Skip-if-identical: the name of an existing destination file with exactly
   * this content (same size, same SHA-256), looking at the original name and
   * its numbered copies (`name (1).ext`, …) left by earlier runs. Null if none.
   */
  async function findIdenticalCopy(folder: DestinationDirectoryLike, item: OrganiseItem, sourceFile: ChunkReadable): Promise<string | null> {
    let sourceChecksum: string | null = null;
    let misses = 0;
    for (let counter = 0; counter <= IDENTICAL_SEARCH_LIMIT; counter += 1) {
      const name = counter === 0 ? item.name : withCounter(item.name, counter);
      const handle = await findExistingFile(folder, name);
      if (!handle) {
        if (counter > 0 && (misses += 1) >= IDENTICAL_SEARCH_GAP) break;
        continue;
      }
      misses = 0;
      const existing = await statDestination(handle, signal);
      if (existing.size !== item.size) continue;
      sourceChecksum ??= await checksumChunked(sourceFile, 'source', { signal, chunkBytes });
      if ((await checksumChunked(existing, 'destination', { signal, chunkBytes })) === sourceChecksum) return name;
    }
    return null;
  }

  async function copyOne(position: number): Promise<void> {
    let item = items[position];
    if (!item) return;
    const label = item.targetName;
    const folderLabel = `${getYearFolder(item.year)} · ${getMediaFolder(item.kind)}`;
    lastStarted = { label, folder: folderLabel };
    inFlight.set(position, { bytes: 0, label, folder: folderLabel });

    const sourceFile = await sources.open(item.sourcePath, signal);
    if (sourceFile.size !== item.size) {
      throw new ItemError('source-changed', 'The original file has changed since it was scanned. Scan the folder again.');
    }
    const folder = await folders.get(item.targetFolder, signal);

    // Skip-if-identical looks at the ORIGINAL name and its numbered copies, even when the plan
    // already chose a new numbered name because the original was taken.
    if (conflictPolicy === 'skip-if-identical' && item.status !== 'copying') {
      const identical = await findIdenticalCopy(folder, item, sourceFile);
      if (identical !== null) {
        await update(position, { status: 'skipped', skipReason: 'identical-exists', targetName: identical, renamed: false, error: null });
        runCompletedBytes += item.size;
        return;
      }
    }

    let target = item.targetName;
    let handle = await findExistingFile(folder, target);
    let reusePlaceholder = false;

    if (handle) {
      const existing = await statDestination(handle, signal);
      const interrupted = item.status === 'copying' && item.attempts > 0;
      const ownPlaceholder = (interrupted || item.status === 'failed') && item.attempts > 0 && existing.size === 0 && item.size > 0;

      if (interrupted && existing.size === item.size) {
        // A previous attempt committed this copy but the tab closed before it was recorded. Verify, don't copy again.
        const sourceChecksum = verification === 'checksum' ? await checksumChunked(sourceFile, 'source', { signal, chunkBytes }) : null;
        const checksum = await verifyWritten(handle, item.size, sourceChecksum);
        await update(position, { status: 'verified', checksum, error: null });
        runCompletedBytes += item.size;
        return;
      }
      if (ownPlaceholder) {
        reusePlaceholder = true;
      } else {
        target = await freeName(folder, item);
        handle = null;
      }
    }

    item = await update(position, {
      status: 'copying',
      targetName: target,
      renamed: target !== item.name,
      attempts: item.attempts + 1,
      error: null,
      skipReason: null,
    });

    const created = handle === null;
    const fileHandle = handle ?? (await createFile(folder, target));
    try {
      const sourceChecksum = await copyChunked(sourceFile, fileHandle, {
        signal,
        chunkBytes,
        hash: verification === 'checksum',
        onBytes: (bytes) => {
          const flight = inFlight.get(position);
          if (flight) flight.bytes += bytes;
          emit();
        },
      });
      const checksum = await verifyWritten(fileHandle, item.size, sourceChecksum);
      await update(position, { status: 'verified', checksum, error: null });
      runCompletedBytes += item.size;
    } catch (error) {
      if (created || reusePlaceholder) await discardIfEmpty(folder, target, fileHandle);
      throw error;
    }
  }

  async function createFile(folder: DestinationDirectoryLike, name: string): Promise<DestinationFileLike> {
    try {
      return await folder.getFileHandle(name, { create: true });
    } catch (error) {
      throw new CopyStageError('destination', error);
    }
  }

  /** Remove the empty placeholder this attempt created, so a failed copy never leaves a 0-byte "photo". Never touches a file with content. */
  async function discardIfEmpty(folder: DestinationDirectoryLike, name: string, handle: DestinationFileLike): Promise<void> {
    try {
      const file = await handle.getFile();
      if (file.size === 0) await removeOwnEmptyFile(folder, name);
    } catch {
      // Best effort. A leftover empty file is reused on retry.
    }
  }

  async function processItem(position: number): Promise<void> {
    try {
      await copyOne(position);
      consecutiveDestinationFailures = 0;
    } catch (error) {
      if (isAbortError(error) && signal?.aborted) return; // stays `copying`; reconciled on resume
      const item = items[position];
      if (!item) return;

      if (error instanceof CopyStageError) {
        const reason = stopReasonFor(error);
        if (reason) {
          // Access lost or disk full: the state of this file is uncertain; keep `copying` so resume reconciles it.
          stop ??= { reason, message: STOP_MESSAGES[reason] };
          if (item.status !== 'copying') await update(position, { error: { code: error.code, message: error.message } });
          return;
        }
        if (error.side === 'destination') {
          consecutiveDestinationFailures += 1;
          if (consecutiveDestinationFailures >= DESTINATION_FAILURE_LIMIT) {
            stop ??= { reason: 'destination-error', message: STOP_MESSAGES['destination-error'] };
          }
        }
        await update(position, { status: 'failed', error: { code: error.code, message: error.message } });
        return;
      }
      const code = error instanceof ItemError ? error.code : 'unknown';
      const message = error instanceof Error ? error.message : 'The file could not be copied.';
      await update(position, { status: 'failed', error: { code, message } });
    } finally {
      inFlight.delete(position);
      emit();
    }
  }

  // ── Copy ─────────────────────────────────────────────────────────────────
  const queue = items.flatMap((item, position) => (item.status === 'verified' || item.status === 'skipped' ? [] : [position]));
  let next = 0;
  emit(true);

  async function worker(): Promise<void> {
    while (stop === null && !signal?.aborted) {
      const position = queue[next];
      next += 1;
      if (position === undefined) return;
      await processItem(position);
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, queue.length)) }, worker));

  if (signal?.aborted) {
    emit(true);
    return { status: 'cancelled', items };
  }
  if (stop) {
    emit(true);
    return { status: 'stopped', reason: stop.reason, message: stop.message, items };
  }

  // ── Final check: every file recorded as copied must still be in the destination at the right size ──
  phase = 'final-check';
  emit(true);
  try {
    for (let position = 0; position < items.length; position += 1) {
      const item = items[position];
      if (item?.status !== 'verified') continue;
      throwIfAborted(signal);
      const folder = await folders.get(item.targetFolder, signal);
      const handle = await findExistingFile(folder, item.targetName);
      const file = handle ? await statDestination(handle, signal) : null;
      if (file?.size !== item.size) {
        await update(position, {
          status: 'failed',
          error: { code: 'missing-after-copy', message: 'The copy is no longer in the destination (or its size changed) after organising.' },
        });
      }
      emit();
    }
  } catch (error) {
    if (isAbortError(error) && signal?.aborted) return { status: 'cancelled', items };
    if (error instanceof CopyStageError) {
      const reason = stopReasonFor(error) ?? 'destination-error';
      return { status: 'stopped', reason, message: STOP_MESSAGES[reason], items };
    }
    throw error;
  }

  emit(true);
  return { status: 'finished', items };
}
