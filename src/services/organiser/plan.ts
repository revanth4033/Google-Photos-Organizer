import type { OrganiseItem, ScannedMedia } from '@/types';
import { getTargetFolderSegments } from './layout';
import { firstFreeName, nameKey } from './naming';

/**
 * Turns a scan inventory into a list of planned copies.
 *
 * - The folder comes from the year the scan resolved (local time zone) and
 *   the media kind. Nothing is re-derived from dates or Google's folders.
 * - Names are preserved; a numbered suffix is added only when the name is
 *   already taken in that destination folder, either by a file that is
 *   already there or by an earlier file in this plan.
 * - Order is deterministic (year, kind, source path), so the same inventory
 *   and destination always produce the same names.
 */

export const folderKey = (segments: readonly string[]) => segments.map(nameKey).join('/');

/** Names already present in a destination folder, keyed by `folderKey`; values are `nameKey`s. */
export type ExistingNames = ReadonlyMap<string, ReadonlySet<string>>;

function compareMedia(a: ScannedMedia, b: ScannedMedia): number {
  const ya = a.date.year ?? Number.POSITIVE_INFINITY;
  const yb = b.date.year ?? Number.POSITIVE_INFINITY;
  if (ya !== yb) return ya - yb;
  if (a.kind !== b.kind) return a.kind === 'image' ? -1 : 1;
  return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
}

/** Every destination folder a plan for these media would use. */
export function plannedFolders(media: readonly ScannedMedia[]): (readonly string[])[] {
  const seen = new Map<string, readonly string[]>();
  for (const m of media) {
    const segments = getTargetFolderSegments(m.date.year, m.kind);
    seen.set(folderKey(segments), segments);
  }
  return [...seen.values()];
}

export function planOrganisation(
  sessionId: string,
  media: readonly ScannedMedia[],
  existing: ExistingNames,
  now: number = Date.now(),
): OrganiseItem[] {
  const taken = new Map<string, Set<string>>();
  const takenIn = (key: string): Set<string> => {
    let set = taken.get(key);
    if (!set) {
      set = new Set(existing.get(key));
      taken.set(key, set);
    }
    return set;
  };

  return [...media].sort(compareMedia).map((m, index) => {
    const targetFolder = getTargetFolderSegments(m.date.year, m.kind);
    const key = folderKey(targetFolder);
    const names = takenIn(key);
    const targetName = firstFreeName(m.name, (candidate) => names.has(nameKey(candidate)));
    names.add(nameKey(targetName));
    return {
      sessionId,
      index,
      sourcePath: m.path,
      name: m.name,
      kind: m.kind,
      size: m.size,
      year: m.date.year,
      targetFolder,
      targetName,
      renamed: targetName !== m.name,
      existedInDestination: existing.get(key)?.has(nameKey(m.name)) ?? false,
      status: 'pending',
      skipReason: null,
      error: null,
      checksum: null,
      attempts: 0,
      updatedAt: now,
    };
  });
}
