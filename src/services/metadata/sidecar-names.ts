import { getMediaFormat } from '../media/registry';

/**
 * Parsing Google Takeout sidecar filenames.
 *
 * Observed conventions (all must be handled; none can be assumed):
 *   IMG_1.jpg.json                                   older exports
 *   IMG_1.jpg.supplemental-metadata.json             current exports
 *   IMG_1.jpg.supplemental-metad.json                suffix truncated to fit a name-length limit
 *   PXL_1.PORTRAIT.jpg.supplemental-metadata.json    extra dots in the media name
 *   VID_1.mp4.supplemental-metadata(1).json          duplicate counter → media is `VID_1(1).mp4`
 *   IMG_1.jpg(1).json                                older form of the same counter
 *   averyveryverylongfilename_with_many_chara.json   media name itself truncated
 *
 * Removing `.json` therefore does NOT reliably give the media filename; the
 * parser produces ranked candidates and the matcher checks them against the
 * files that really exist.
 */

const SUPPLEMENTAL_MARKER = 'supplemental-metadata';
const DUPLICATE_COUNTER = /^(.*)\((\d+)\)$/;

export type SidecarMarker = 'supplemental' | 'supplemental-truncated' | 'none';

export interface SidecarNameInfo {
  /** NFC-normalised name with `.json`, the metadata marker and the duplicate counter removed. */
  readonly base: string;
  /** The `(n)` counter, if present. */
  readonly duplicateIndex: number | null;
  readonly marker: SidecarMarker;
  /**
   * Media filenames to look for, best first. With a duplicate counter the
   * first candidate re-inserts it before the extension (`a(1).jpg`); the
   * plain base is only a fallback.
   */
  readonly candidates: readonly string[];
  /** True when the name itself says this is per-item media metadata. */
  readonly looksLikeMediaSidecar: boolean;
}

/** `a.jpg` + 1 → `a(1).jpg`; `noext` + 1 → `noext(1)`. */
export function insertDuplicateCounter(fileName: string, index: number): string {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0) return `${fileName}(${index})`;
  return `${fileName.slice(0, dot)}(${index})${fileName.slice(dot)}`;
}

function stripMarker(stem: string): { base: string; marker: SidecarMarker } {
  const dot = stem.lastIndexOf('.');
  if (dot > 0) {
    const segment = stem.slice(dot + 1).toLowerCase();
    if (segment.length > 0 && SUPPLEMENTAL_MARKER.startsWith(segment)) {
      return {
        base: stem.slice(0, dot),
        marker: segment === SUPPLEMENTAL_MARKER ? 'supplemental' : 'supplemental-truncated',
      };
    }
  }
  return { base: stem, marker: 'none' };
}

/** Parse a `.json` filename. Returns null for anything that isn't JSON. */
export function parseSidecarName(fileName: string): SidecarNameInfo | null {
  const name = fileName.normalize('NFC');
  if (!name.toLowerCase().endsWith('.json')) return null;
  let stem = name.slice(0, -'.json'.length);

  let duplicateIndex: number | null = null;
  const counter = DUPLICATE_COUNTER.exec(stem);
  if (counter?.[1] && counter[2]) {
    duplicateIndex = Number.parseInt(counter[2], 10);
    stem = counter[1];
  }

  const { base, marker } = stripMarker(stem);
  const candidates = duplicateIndex === null ? [base] : [insertDuplicateCounter(base, duplicateIndex), base];

  return {
    base,
    duplicateIndex,
    marker,
    candidates,
    looksLikeMediaSidecar: marker !== 'none' || getMediaFormat(base) !== null,
  };
}
