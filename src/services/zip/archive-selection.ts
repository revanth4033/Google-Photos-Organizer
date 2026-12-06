import type {
  ArchiveCandidate,
  ArchiveRejection,
  SelectedArchive,
  TakeoutArchiveName,
} from '@/types';

/**
 * Pure archive-selection rules. Kept free of React/Zustand so they are easy
 * to unit test and reuse.
 */

/**
 * Matches Google Takeout archive names, e.g.
 *   takeout-20240315T081237Z-001.zip
 *   takeout-20240315T081237Z-2-001.zip   (multiple exports created at the same time)
 */
const TAKEOUT_NAME_PATTERN = /^takeout-(\d{8}T\d{6}Z(?:-\d+)?)-(\d{3,})\.zip$/i;

export function parseTakeoutArchiveName(fileName: string): TakeoutArchiveName | null {
  const match = TAKEOUT_NAME_PATTERN.exec(fileName);
  if (!match?.[1] || !match[2]) return null;
  return { exportId: match[1], part: Number.parseInt(match[2], 10) };
}

export function isZipFileName(fileName: string): boolean {
  return fileName.toLowerCase().endsWith('.zip');
}

/**
 * Identity used to avoid adding the same archive twice. Name + size + mtime
 * is reliable for Takeout parts and works for both handle and File sources.
 */
function archiveKey(a: Pick<ArchiveCandidate, 'name' | 'size' | 'lastModified'>): string {
  return `${a.name}\u0000${a.size}\u0000${a.lastModified}`;
}

/** Takeout parts sort by export then part number; other archives sort by name after them. */
export function compareArchives(a: SelectedArchive, b: SelectedArchive): number {
  if (a.takeout && b.takeout) {
    return a.takeout.exportId.localeCompare(b.takeout.exportId) || a.takeout.part - b.takeout.part;
  }
  if (a.takeout) return -1;
  if (b.takeout) return 1;
  return a.name.localeCompare(b.name, undefined, { numeric: true });
}

export interface MergeResult {
  readonly archives: SelectedArchive[];
  readonly added: number;
  readonly rejected: ArchiveRejection[];
}

export function mergeArchiveSelection(
  current: readonly SelectedArchive[],
  candidates: readonly ArchiveCandidate[],
  createId: () => string = () => crypto.randomUUID(),
): MergeResult {
  const seen = new Set(current.map(archiveKey));
  const next = [...current];
  const rejected: ArchiveRejection[] = [];

  for (const candidate of candidates) {
    if (!isZipFileName(candidate.name)) {
      rejected.push({ name: candidate.name, reason: 'not-zip' });
      continue;
    }
    if (candidate.size === 0) {
      rejected.push({ name: candidate.name, reason: 'empty' });
      continue;
    }
    const key = archiveKey(candidate);
    if (seen.has(key)) {
      rejected.push({ name: candidate.name, reason: 'duplicate' });
      continue;
    }
    seen.add(key);
    next.push({ ...candidate, id: createId(), takeout: parseTakeoutArchiveName(candidate.name) });
  }

  next.sort(compareArchives);
  return { archives: next, added: next.length - current.length, rejected };
}

export interface MissingParts {
  readonly exportId: string;
  readonly parts: readonly number[];
}

/**
 * Detect gaps in Takeout part numbers (e.g. 001, 002, 004 → 003 missing).
 * Takeout filenames don't encode the total number of parts, so missing
 * trailing parts cannot be detected.
 */
export function findMissingTakeoutParts(archives: readonly SelectedArchive[]): MissingParts[] {
  const partsByExport = new Map<string, Set<number>>();
  for (const { takeout } of archives) {
    if (!takeout) continue;
    const parts = partsByExport.get(takeout.exportId) ?? new Set<number>();
    parts.add(takeout.part);
    partsByExport.set(takeout.exportId, parts);
  }

  const result: MissingParts[] = [];
  for (const [exportId, parts] of partsByExport) {
    const highest = Math.max(...parts);
    const missing: number[] = [];
    for (let part = 1; part < highest; part += 1) {
      if (!parts.has(part)) missing.push(part);
    }
    if (missing.length > 0) result.push({ exportId, parts: missing });
  }
  return result;
}

export function totalArchiveBytes(archives: readonly SelectedArchive[]): number {
  return archives.reduce((sum, a) => sum + a.size, 0);
}

export function describeRejection(reason: ArchiveRejection['reason']): string {
  switch (reason) {
    case 'not-zip':
      return 'not a ZIP archive';
    case 'empty':
      return 'the file is empty';
    case 'duplicate':
      return 'already selected';
  }
}
