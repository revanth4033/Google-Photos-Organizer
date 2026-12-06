import type { SelectedArchive } from '@/types';
import { toFileAccessError } from './errors';

export type ArchiveCheckResult = 'ok' | 'missing' | 'changed' | 'not-zip' | 'unreadable';

/** ZIP signatures: local file header, empty archive, spanned archive. */
const ZIP_SIGNATURES = [0x04034b50, 0x06054b50, 0x08074b50] as const;

/** True if the first four bytes are a known ZIP signature (little-endian). */
export function hasZipSignature(header: ArrayBuffer): boolean {
  if (header.byteLength < 4) return false;
  const signature = new DataView(header).getUint32(0, true);
  return (ZIP_SIGNATURES as readonly number[]).includes(signature);
}

async function resolveFile(archive: SelectedArchive): Promise<File> {
  return archive.source.kind === 'handle' ? archive.source.handle.getFile() : archive.source.file;
}

/**
 * Lightweight pre-flight check before scanning: confirms the archive still
 * exists, hasn't changed since selection, and starts with a ZIP signature.
 * Reads only the first 4 bytes — never the whole archive.
 */
export async function checkArchive(archive: SelectedArchive): Promise<ArchiveCheckResult> {
  let file: File;
  try {
    file = await resolveFile(archive);
  } catch (error) {
    return toFileAccessError(error).code === 'not-found' ? 'missing' : 'unreadable';
  }

  if (file.size !== archive.size || file.lastModified !== archive.lastModified) return 'changed';

  try {
    const header = await file.slice(0, 4).arrayBuffer();
    return hasZipSignature(header) ? 'ok' : 'not-zip';
  } catch (error) {
    // A File from <input> whose underlying file was deleted throws NotReadableError/NotFoundError.
    return toFileAccessError(error).code === 'not-found' ? 'missing' : 'unreadable';
  }
}
