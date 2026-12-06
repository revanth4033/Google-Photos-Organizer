import type { MediaKind } from '@/types';

/**
 * The output folder layout. This is the product's contract with the user's
 * filesystem, so it is defined once here and shared by the UI and the
 * organisation engine.
 *
 *   <destination>/Google Photos Backup/<year | Unknown Date>/<Images | Videos>/<file>
 */

export const BACKUP_ROOT_FOLDER = 'Google Photos Backup';
export const UNKNOWN_DATE_FOLDER = 'Unknown Date';

const MEDIA_FOLDERS: Readonly<Record<MediaKind, string>> = {
  image: 'Images',
  video: 'Videos',
};

/**
 * Year folder for an already-resolved capture year, or `Unknown Date`.
 *
 * Takes the YEAR, not a timestamp: the scan resolves each file's year once,
 * in the Mac's local time zone (services/metadata/date-resolution.ts). Doing
 * any date conversion here would risk applying a time zone a second time.
 */
export function getYearFolder(year: number | null): string {
  if (year === null || !Number.isInteger(year)) return UNKNOWN_DATE_FOLDER;
  return String(year);
}

export function getMediaFolder(kind: MediaKind): string {
  return MEDIA_FOLDERS[kind];
}

/** Folder segments, relative to the destination, that a file of this year and kind goes into. */
export function getTargetFolderSegments(year: number | null, kind: MediaKind): readonly string[] {
  return [BACKUP_ROOT_FOLDER, getYearFolder(year), getMediaFolder(kind)];
}

/** Relative path segments for a file inside the destination folder. */
export function getTargetPathSegments(year: number | null, kind: MediaKind, fileName: string): readonly string[] {
  return [...getTargetFolderSegments(year, kind), fileName];
}
