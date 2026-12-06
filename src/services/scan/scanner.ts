import { FileAccessError, toFileAccessError } from '@/lib/filesystem/errors';
import { throwIfAborted, walkDirectory, type WalkableDirectory, type WalkableFile } from '@/lib/filesystem/source-walker';
import type {
  JsonFileKind,
  MediaKind,
  ScanIssue,
  ScannedJson,
  ScannedMedia,
  ScanPhase,
  ScanProgress,
  ScanResult,
  UnsupportedFile,
} from '@/types';
import { classifyFileName } from '../media/registry';
import { findCompanions } from '../metadata/companions';
import { collectDateCandidates, resolveCaptureDate } from '../metadata/date-resolution';
import { MAX_SIDECAR_BYTES, parseTakeoutJson, type TakeoutSidecarData } from '../metadata/sidecar-content';
import { matchSidecars, type MatchableSidecar } from '../metadata/sidecar-matcher';
import { parseSidecarName, type SidecarNameInfo } from '../metadata/sidecar-names';
import { findDuplicateNames } from './duplicates';
import { summariseInventory, summariseYears } from './inventory';
import { folderYearHint, locateInLibrary, type LibraryLocation } from './library-path';

/**
 * Read-only scan of an extracted Google Takeout folder.
 *
 * 1. Discover: walk the tree once. Media files are only stat'ed (`getFile()`
 *    yields size and mtime without reading data); JSON files, which are
 *    small, are read and parsed straight away, and only the parsed fields are
 *    kept. Work happens in bounded batches so memory and concurrency stay flat.
 * 2. Match: pair sidecars with media by library path (across archives).
 * 3. Finalise: resolve dates, find duplicate names, total everything.
 *
 * Failures on individual files or folders are recorded and the scan goes on.
 * Nothing is ever written.
 */

export interface ScanOptions {
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: ScanProgress) => void;
  /** Minimum time between progress callbacks. */
  readonly progressIntervalMs?: number;
  /** Files stat'ed / read concurrently. */
  readonly batchSize?: number;
  readonly now?: () => number;
}

/** After this many permission errors in a row, assume access to the folder was revoked. */
const PERMISSION_FAILURE_LIMIT = 20;

interface MediaEntry {
  readonly path: string;
  readonly name: string;
  readonly extension: string;
  readonly kind: MediaKind;
  readonly size: number;
  readonly lastModified: number;
  readonly location: LibraryLocation;
}

interface JsonEntry {
  readonly path: string;
  readonly name: string;
  readonly size: number;
  readonly location: LibraryLocation;
  readonly nameInfo: SidecarNameInfo | null;
  readonly kind: JsonFileKind;
  readonly data: TakeoutSidecarData | null;
}

interface PendingFile {
  readonly segments: readonly string[];
  readonly file: WalkableFile;
  readonly category: 'image' | 'video' | 'json';
  readonly extension: string;
}

const joinPath = (segments: readonly string[]) => segments.join('/');
const byPath = (a: { path: string }, b: { path: string }) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

export async function scanTakeoutFolder(root: WalkableDirectory, options: ScanOptions = {}): Promise<ScanResult> {
  const { signal, onProgress, progressIntervalMs = 150, batchSize = 64 } = options;
  const now = options.now ?? Date.now;
  const startedAt = now();

  const media: MediaEntry[] = [];
  const json: JsonEntry[] = [];
  const unsupported: UnsupportedFile[] = [];
  const issues: ScanIssue[] = [];
  let ignoredCount = 0;
  let directoryCount = 0;
  let fileCount = 0;
  let mediaBytes = 0;
  let currentPath: string | null = null;
  let consecutivePermissionErrors = 0;

  let lastEmit = 0;
  function emit(phase: ScanPhase, force = false): void {
    if (!onProgress) return;
    const time = now();
    if (!force && time - lastEmit < progressIntervalMs) return;
    lastEmit = time;
    onProgress({
      phase,
      directoriesScanned: directoryCount,
      filesFound: fileCount,
      mediaFound: media.length,
      jsonFound: json.length,
      mediaBytes,
      issueCount: issues.length,
      currentPath,
      elapsedMs: time - startedAt,
    });
  }

  function recordFailure(issue: ScanIssue): void {
    issues.push(issue);
    if (issue.code === 'permission-denied') {
      consecutivePermissionErrors += 1;
      if (consecutivePermissionErrors >= PERMISSION_FAILURE_LIMIT) {
        throw new FileAccessError(
          'permission-denied',
          'Access to the Takeout folder was lost during the scan. Reconnect the folder and scan again.',
        );
      }
    }
  }

  async function processFile(pending: PendingFile): Promise<void> {
    const path = joinPath(pending.segments);
    const name = pending.segments[pending.segments.length - 1] ?? '';
    const location = locateInLibrary(pending.segments);

    let file;
    try {
      file = await pending.file.getFile();
    } catch (error) {
      const e = toFileAccessError(error);
      recordFailure({
        kind: pending.category === 'json' ? 'json-unreadable' : 'file-unreadable',
        path,
        code: e.code,
        message: e.message,
      });
      if (pending.category === 'json') {
        json.push({ path, name, size: 0, location, nameInfo: parseSidecarName(name), kind: 'unreadable', data: null });
      }
      return;
    }
    consecutivePermissionErrors = 0;

    if (pending.category !== 'json') {
      media.push({
        path,
        name,
        extension: pending.extension,
        kind: pending.category,
        size: file.size,
        lastModified: file.lastModified,
        location,
      });
      mediaBytes += file.size;
      return;
    }

    const nameInfo = parseSidecarName(name);
    if (file.size > MAX_SIDECAR_BYTES) {
      issues.push({
        kind: 'json-too-large',
        path,
        code: 'too-large',
        message: `JSON file is larger than ${MAX_SIDECAR_BYTES / 1024 / 1024} MB, so it was not read as a sidecar.`,
      });
      json.push({ path, name, size: file.size, location, nameInfo, kind: 'unreadable', data: null });
      return;
    }

    let text: string;
    try {
      text = await file.text();
    } catch (error) {
      const e = toFileAccessError(error);
      recordFailure({ kind: 'json-unreadable', path, code: e.code, message: e.message });
      json.push({ path, name, size: file.size, location, nameInfo, kind: 'unreadable', data: null });
      return;
    }

    const parsed = parseTakeoutJson(text, name, now());
    if (!parsed.ok) {
      issues.push({ kind: 'json-invalid', path, code: 'invalid-json', message: parsed.error });
      json.push({ path, name, size: file.size, location, nameInfo, kind: 'invalid', data: null });
      return;
    }
    json.push({ path, name, size: file.size, location, nameInfo, kind: parsed.kind, data: parsed.data });
  }

  async function flush(batch: PendingFile[]): Promise<void> {
    if (batch.length === 0) return;
    throwIfAborted(signal);
    const results = await Promise.allSettled(batch.map(processFile));
    // processFile only rejects for a fatal condition (lost permission).
    for (const result of results) if (result.status === 'rejected') throw result.reason;
    batch.length = 0;
    emit('discovering');
  }

  // ── 1. Discover ──────────────────────────────────────────────────────────
  emit('discovering', true);
  const batch: PendingFile[] = [];
  const walker = walkDirectory(root, {
    signal,
    onEnterDirectory: (path) => {
      currentPath = path.length > 0 ? joinPath(path) : root.name;
    },
  });

  for await (const event of walker) {
    switch (event.type) {
      case 'directory':
        directoryCount += 1;
        emit('discovering');
        break;
      case 'directory-skipped':
        break;
      case 'directory-error':
        recordFailure({
          kind: 'directory-unreadable',
          path: joinPath(event.path),
          code: event.error.code,
          message: event.error.message,
        });
        break;
      case 'file': {
        fileCount += 1;
        const name = event.path[event.path.length - 1] ?? '';
        const { category, extension } = classifyFileName(name);
        if (category === 'ignored') ignoredCount += 1;
        else if (category === 'unsupported') unsupported.push({ path: joinPath(event.path), name, extension });
        else {
          batch.push({ segments: event.path, file: event.file, category, extension });
          if (batch.length >= batchSize) await flush(batch);
        }
        break;
      }
    }
  }
  await flush(batch);
  currentPath = null;

  // ── 2. Match ─────────────────────────────────────────────────────────────
  throwIfAborted(signal);
  emit('matching', true);

  media.sort(byPath);
  json.sort(byPath);

  const candidates: MatchableSidecar[] = [];
  json.forEach((entry, id) => {
    if (isSidecarCandidate(entry) && entry.nameInfo) {
      candidates.push({ id, folder: entry.location.libraryFolder, nameInfo: entry.nameInfo, title: entry.data?.title ?? null });
    }
  });
  const matchable = media.map((m, id) => ({ id, folder: m.location.libraryFolder, name: m.name }));
  const { bySidecar, byMedia } = matchSidecars(matchable, candidates);

  const companions = findCompanions(
    media.map((m, id) => ({ id, folder: m.location.libraryFolder, name: m.name, kind: m.kind, hasSidecar: byMedia.has(id) })),
  );

  // ── 3. Finalise ──────────────────────────────────────────────────────────
  throwIfAborted(signal);
  emit('finalising', true);
  const scanTime = now();
  const sidecarOf = (mediaId: number): JsonEntry | null => {
    const jsonId = byMedia.get(mediaId);
    return jsonId === undefined ? null : (json[jsonId] ?? null);
  };

  const scannedMedia: ScannedMedia[] = media.map((m, id) => {
    const sidecar = sidecarOf(id);
    const companion = sidecar ? undefined : companions.get(id);
    const companionMedia = companion ? media[companion.companionId] : undefined;
    const companionSidecar = companion ? sidecarOf(companion.companionId) : null;

    const candidatesForDate = collectDateCandidates(
      {
        fileName: m.name,
        sidecarPhotoTaken: sidecar?.data?.photoTakenTime ?? null,
        sidecarCreation: sidecar?.data?.creationTime ?? null,
        companionPhotoTaken: companionSidecar?.data?.photoTakenTime ?? null,
      },
      scanTime,
    );

    return {
      path: m.path,
      libraryPath: m.location.libraryPath,
      name: m.name,
      extension: m.extension,
      kind: m.kind,
      size: m.size,
      lastModified: m.lastModified,
      folderYear: folderYearHint(m.location.libraryFolder),
      metadataStatus: sidecar ? 'sidecar' : companionMedia ? 'companion' : 'none',
      sidecarPath: sidecar?.path ?? null,
      matchMethod: sidecar ? (bySidecar.get(byMedia.get(id) ?? -1)?.method ?? null) : null,
      sidecarInvalid: sidecar !== null && sidecar.data === null,
      companionPath: companionMedia?.path ?? null,
      companionReason: companionMedia ? (companion?.reason ?? null) : null,
      date: resolveCaptureDate(candidatesForDate),
    };
  });

  const candidateIds = new Set(candidates.map((c) => c.id));
  const scannedJson: ScannedJson[] = json.map((entry, id) => {
    const match = bySidecar.get(id);
    return {
      path: entry.path,
      libraryPath: entry.location.libraryPath,
      name: entry.name,
      size: entry.size,
      kind: entry.kind,
      status: match ? 'matched' : candidateIds.has(id) ? 'unmatched' : 'not-media-metadata',
      matchMethod: match?.method ?? null,
      matchedMediaPaths: match ? match.mediaIds.map((mediaId) => media[mediaId]?.path ?? '') : [],
      title: entry.data?.title ?? null,
      photoTakenTimestamp: entry.data?.photoTakenTime?.raw ?? null,
    };
  });

  const duplicates = findDuplicateNames(scannedMedia);
  const years = summariseYears(scannedMedia);
  unsupported.sort(byPath);
  issues.sort(byPath);

  const parts = {
    media: scannedMedia,
    json: scannedJson,
    unsupported,
    issues,
    duplicates,
    ignoredCount,
    directoryCount,
    fileCount,
  };
  const result: ScanResult = {
    rootName: root.name,
    startedAt,
    finishedAt: now(),
    summary: summariseInventory(parts, years),
    years,
    ...parts,
  };
  return result;
}

/**
 * Should this JSON be paired with a media file? Per-item sidecars (by
 * content), plus anything whose *name* says it is one, even if its content
 * is unreadable or invalid, so a broken sidecar is reported against its
 * media file instead of disappearing. Invalid JSON with an unrecognisable
 * name is also kept as a candidate, so it is reported as unmatched rather
 * than assumed harmless.
 */
function isSidecarCandidate(entry: JsonEntry): boolean {
  if (!entry.nameInfo || entry.kind === 'album-metadata') return false;
  if (entry.kind === 'media-sidecar' || entry.kind === 'invalid' || entry.kind === 'unreadable') return true;
  return entry.nameInfo.looksLikeMediaSidecar;
}
