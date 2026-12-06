import type { SidecarMatchMethod } from '@/types';
import { insertDuplicateCounter, type SidecarNameInfo } from './sidecar-names';

/**
 * Pairs sidecar JSON files with media files.
 *
 * Everything is keyed by the *library folder* (the path inside `Google
 * Photos/`), never by the physical folder: Takeout splits one library across
 * several archives and a sidecar is often in a different archive from its
 * media file.
 *
 * Matching runs in passes, most reliable first, and a media file can be
 * claimed by only one sidecar. Doing every exact match before any fuzzy one
 * stops, say, `a.jpg.supplemental-metadata(1).json` (which belongs to
 * `a(1).jpg`) from taking `a.jpg` when `a(1).jpg` is missing.
 */

export interface MatchableMedia {
  /** Index into the caller's media array. */
  readonly id: number;
  /** Library folder, e.g. `Photos from 2021` (empty string at the top level). */
  readonly folder: string;
  readonly name: string;
}

export interface MatchableSidecar {
  readonly id: number;
  readonly folder: string;
  readonly nameInfo: SidecarNameInfo;
  /** The JSON `title` field, if it could be read. */
  readonly title: string | null;
}

export interface SidecarMatch {
  /** Usually one; several only when the same library path exists in more than one archive (e.g. extracted twice). */
  readonly mediaIds: readonly number[];
  readonly method: SidecarMatchMethod;
}

export interface MatchResult {
  readonly bySidecar: ReadonlyMap<number, SidecarMatch>;
  /** Media id → sidecar id. */
  readonly byMedia: ReadonlyMap<number, number>;
}

/** Shortest base name for which a prefix match is trusted. */
const MIN_PREFIX_LENGTH = 10;

const nfc = (value: string) => value.normalize('NFC');
const keyOf = (folder: string, name: string) => `${nfc(folder)}\u0000${nfc(name)}`;
const lowerKeyOf = (folder: string, name: string) => keyOf(folder, name).toLowerCase();

function group<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

export function matchSidecars(media: readonly MatchableMedia[], sidecars: readonly MatchableSidecar[]): MatchResult {
  const exactIndex = group(media, (m) => keyOf(m.folder, m.name));
  const lowerIndex = group(media, (m) => lowerKeyOf(m.folder, m.name));
  const byFolder = group(media, (m) => nfc(m.folder));

  const bySidecar = new Map<number, SidecarMatch>();
  const byMedia = new Map<number, number>();

  const isFree = (items: readonly MatchableMedia[]) => items.every((m) => !byMedia.has(m.id));

  function claim(sidecar: MatchableSidecar, items: readonly MatchableMedia[] | undefined, method: SidecarMatchMethod) {
    if (!items || items.length === 0 || bySidecar.has(sidecar.id) || !isFree(items)) return false;
    for (const m of items) byMedia.set(m.id, sidecar.id);
    bySidecar.set(sidecar.id, { mediaIds: items.map((m) => m.id), method });
    return true;
  }

  const pending = () => sidecars.filter((s) => !bySidecar.has(s.id));

  // Pass 1: primary candidate, exact.
  for (const s of sidecars) {
    const [primary] = s.nameInfo.candidates;
    if (primary === undefined) continue;
    const method: SidecarMatchMethod = s.nameInfo.duplicateIndex === null ? 'exact' : 'duplicate-counter';
    claim(s, exactIndex.get(keyOf(s.folder, primary)), method);
  }

  // Pass 2: primary candidate, ignoring case.
  for (const s of pending()) {
    const [primary] = s.nameInfo.candidates;
    if (primary === undefined) continue;
    claim(s, lowerIndex.get(lowerKeyOf(s.folder, primary)), 'case-insensitive');
  }

  // Pass 3: fallback candidates (the base name without the duplicate counter).
  for (const s of pending()) {
    for (const candidate of s.nameInfo.candidates.slice(1)) {
      if (claim(s, exactIndex.get(keyOf(s.folder, candidate)), 'exact')) break;
      if (claim(s, lowerIndex.get(lowerKeyOf(s.folder, candidate)), 'case-insensitive')) break;
    }
  }

  // Pass 4: the sidecar's own `title` field.
  for (const s of pending()) {
    if (!s.title) continue;
    const names =
      s.nameInfo.duplicateIndex === null ? [s.title] : [insertDuplicateCounter(s.title, s.nameInfo.duplicateIndex), s.title];
    for (const name of names) {
      if (claim(s, exactIndex.get(keyOf(s.folder, name)), 'title')) break;
      if (claim(s, lowerIndex.get(lowerKeyOf(s.folder, name)), 'title')) break;
    }
  }

  // Pass 5: truncated names — the base must prefix exactly one unclaimed media name in the folder.
  for (const s of pending()) {
    const base = nfc(s.nameInfo.base).toLowerCase();
    if (base.length < MIN_PREFIX_LENGTH) continue;
    const inFolder = byFolder.get(nfc(s.folder)) ?? [];
    const hits = inFolder.filter((m) => !byMedia.has(m.id) && nfc(m.name).toLowerCase().startsWith(base));
    const names = new Set(hits.map((m) => nfc(m.name)));
    if (names.size === 1) claim(s, hits, 'truncated-name');
  }

  return { bySidecar, byMedia };
}
