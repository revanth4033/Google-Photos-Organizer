/**
 * Locating the Google Photos library inside an extracted Takeout tree.
 *
 * The user selects a parent folder that may contain several extracted
 * archives, nested in different ways:
 *   Takeout/Google Photos/Photos from 2021/IMG_1.jpg
 *   Takeout 2/Google Photos/Photos from 2021/IMG_1.jpg.supplemental-metadata.json
 *   Takeout Export/Takeout/Google Photos/Photos from 2022/…
 *
 * The *library path* is everything after the last `Google Photos` folder
 * (localised names included). Two files with the same library path belong to
 * the same place in the user's library, whichever archive they came from.
 * If no such folder exists, everything after the last `Takeout` folder is
 * used, and failing that the path as selected.
 */

const LIBRARY_ROOT_NAMES: ReadonlySet<string> = new Set([
  'google photos',
  'google fotos',
  'google foto',
  'google zdjęcia',
  'google フォト',
  'google 相簿',
  'google 相册',
  'google 포토',
  'google фото',
]);

const TAKEOUT_FOLDER = /^takeout(?:[\s_-]*\(?\d+\)?)?$/iu;

/** Matches localised "Photos from 2021" style folder names and captures the year. */
const YEAR_FOLDER = /^(?:photos|fotos|foto|zdjęcia|фото)\b.*?\b((?:19|20)\d{2})$/iu;

export interface LibraryLocation {
  /** Library path segments, file name last. */
  readonly librarySegments: readonly string[];
  /** Library folder (all but the file name), `/`-joined; empty at the library root. */
  readonly libraryFolder: string;
  readonly libraryPath: string;
}

export function isLibraryRootName(name: string): boolean {
  return LIBRARY_ROOT_NAMES.has(name.normalize('NFC').toLowerCase());
}

export function locateInLibrary(segments: readonly string[]): LibraryLocation {
  const folders = segments.slice(0, -1);
  let start = -1;
  for (let i = folders.length - 1; i >= 0; i -= 1) {
    if (isLibraryRootName(folders[i] ?? '')) {
      start = i + 1;
      break;
    }
  }
  if (start < 0) {
    for (let i = folders.length - 1; i >= 0; i -= 1) {
      if (TAKEOUT_FOLDER.test(folders[i] ?? '')) {
        start = i + 1;
        break;
      }
    }
  }
  const librarySegments = start < 0 ? segments : segments.slice(start);
  return {
    librarySegments,
    libraryFolder: librarySegments.slice(0, -1).join('/'),
    libraryPath: librarySegments.join('/'),
  };
}

/** Year from a `Photos from 2021` folder anywhere in the library folder, or null. A hint only. */
export function folderYearHint(libraryFolder: string): number | null {
  for (const segment of libraryFolder.split('/').reverse()) {
    const match = YEAR_FOLDER.exec(segment.normalize('NFC'));
    if (match?.[1]) return Number(match[1]);
  }
  return null;
}
