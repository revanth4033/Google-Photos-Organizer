import type { ArchiveCandidate } from '@/types';
import { getBrowserCapabilities } from '../browser-support';
import { toFileAccessError, unsupportedError } from './errors';

const ZIP_PICKER_TYPES: FilePickerAcceptType[] = [
  {
    description: 'Google Takeout ZIP archives',
    accept: { 'application/zip': ['.zip'] },
  },
];

/**
 * Open the native file picker for one or more ZIP archives.
 * Returns an empty array if the user cancels.
 *
 * Reading `getFile()` only fetches file metadata (name, size, mtime); the
 * archive contents are not read into memory.
 */
export async function pickArchivesWithFilePicker(): Promise<ArchiveCandidate[]> {
  if (!getBrowserCapabilities().openFilePicker) throw unsupportedError('The file picker');

  let handles: FileSystemFileHandle[];
  try {
    handles = await window.showOpenFilePicker({
      id: 'takeout-archives',
      multiple: true,
      types: ZIP_PICKER_TYPES,
      excludeAcceptAllOption: true,
      startIn: 'downloads',
    });
  } catch (error) {
    const normalised = toFileAccessError(error);
    if (normalised.code === 'aborted') return [];
    throw normalised;
  }

  return Promise.all(
    handles.map(async (handle) => {
      const file = await handle.getFile();
      return {
        name: file.name,
        size: file.size,
        lastModified: file.lastModified,
        source: { kind: 'handle', handle },
      } satisfies ArchiveCandidate;
    }),
  );
}

/** Convert files from an `<input type="file">` (fallback path) into candidates. */
export function filesToArchiveCandidates(files: Iterable<File>): ArchiveCandidate[] {
  return Array.from(files, (file) => ({
    name: file.name,
    size: file.size,
    lastModified: file.lastModified,
    source: { kind: 'file', file },
  }));
}

/** Accept attribute for the fallback `<input type="file">`. */
export const ZIP_INPUT_ACCEPT = '.zip,application/zip,application/x-zip-compressed';
