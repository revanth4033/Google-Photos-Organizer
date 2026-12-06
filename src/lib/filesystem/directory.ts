import type { DestinationInspection } from '@/types';
import { BACKUP_ROOT_FOLDER } from '@/services/organiser';
import { getBrowserCapabilities } from '../browser-support';
import { toFileAccessError, unsupportedError } from './errors';

/**
 * Open the native folder picker, requesting read/write access up front so
 * the user sees a single, clear permission prompt.
 * Returns null if the user cancels.
 */
export async function pickDestinationDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (!getBrowserCapabilities().directoryPicker) throw unsupportedError('Folder selection');

  try {
    return await window.showDirectoryPicker({
      id: 'backup-destination',
      mode: 'readwrite',
      startIn: 'documents',
    });
  } catch (error) {
    const normalised = toFileAccessError(error);
    if (normalised.code === 'aborted') return null;
    throw normalised;
  }
}

/**
 * Open the native folder picker for the extracted Google Takeout folder.
 * Requests read access only: the source is never modified.
 * Returns null if the user cancels.
 */
export async function pickSourceDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (!getBrowserCapabilities().directoryPicker) throw unsupportedError('Folder selection');

  try {
    return await window.showDirectoryPicker({
      id: 'takeout-source',
      mode: 'read',
      startIn: 'downloads',
    });
  } catch (error) {
    const normalised = toFileAccessError(error);
    if (normalised.code === 'aborted') return null;
    throw normalised;
  }
}

/**
 * How the destination relates to the source folder:
 * - `same`: the same folder.
 * - `destination-inside-source`: output would be written inside the Takeout folder.
 * - `source-inside-output`: the Takeout folder is inside the destination's
 *   `Google Photos Backup` folder, so copying would write into (and could
 *   re-read) the source.
 * - `separate`: anything else. A source elsewhere inside the destination
 *   (e.g. both under Downloads) is safe: only `Google Photos Backup` is written.
 */
export type FolderRelationship = 'same' | 'destination-inside-source' | 'source-inside-output' | 'separate';

/** The minimal handle API used for the check, so it can be tested with fakes. */
export interface ComparableDirectory<T> {
  isSameEntry(other: T): Promise<boolean>;
  resolve(possibleDescendant: T): Promise<string[] | null>;
}

export async function getFolderRelationship<T extends ComparableDirectory<T>>(
  source: T,
  destination: T,
): Promise<FolderRelationship> {
  try {
    if (await source.isSameEntry(destination)) return 'same';
    if ((await source.resolve(destination)) !== null) return 'destination-inside-source';
    const sourceWithinDestination = await destination.resolve(source);
    if (sourceWithinDestination?.[0] === BACKUP_ROOT_FOLDER) return 'source-inside-output';
    return 'separate';
  } catch (error) {
    throw toFileAccessError(error);
  }
}

/**
 * Read-only inspection of a destination folder. Never creates or modifies
 * anything. Requires at least read permission.
 */
export async function inspectDestination(
  directory: FileSystemDirectoryHandle,
): Promise<DestinationInspection> {
  let hasExistingBackupFolder = false;
  try {
    await directory.getDirectoryHandle(BACKUP_ROOT_FOLDER, { create: false });
    hasExistingBackupFolder = true;
  } catch (error) {
    const normalised = toFileAccessError(error);
    // NotFound / TypeMismatch (a *file* with that name) both mean "no backup folder".
    if (normalised.code !== 'not-found') throw normalised;
  }

  return {
    hasExistingBackupFolder,
    isNamedLikeBackupRoot: directory.name === BACKUP_ROOT_FOLDER,
  };
}

/** Confirms a file handle still points at an existing file and returns its current size. */
export async function readFileHandleSize(handle: FileSystemFileHandle): Promise<number> {
  try {
    const file = await handle.getFile();
    return file.size;
  } catch (error) {
    throw toFileAccessError(error);
  }
}

/**
 * Show a folder in the system folder picker (read-only). Browsers can't open
 * Finder directly; this is the closest the File System Access API allows.
 * The user can look inside and then close the picker. Nothing is selected
 * or changed. Returns false if the browser can't do this.
 */
export async function showFolderInPicker(folder: FileSystemDirectoryHandle): Promise<boolean> {
  if (!getBrowserCapabilities().directoryPicker) return false;
  try {
    await window.showDirectoryPicker({ id: 'browse-backup', mode: 'read', startIn: folder });
  } catch (error) {
    const normalised = toFileAccessError(error);
    if (normalised.code !== 'aborted') throw normalised;
  }
  return true;
}
