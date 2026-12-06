import type { SelectedArchive } from '@/types';
import type { ProcessingOptions } from '../processing/types';

/**
 * Contract for a ZIP engine. DORMANT: Phase 02 scans extracted folders
 * instead (see services/scan). Kept for possible future ZIP input.
 *
 * Constraints any implementation must honour:
 * - Read archives with random access (`Blob.slice`) or streaming. Never load
 *   an entire archive into memory — Takeout parts are commonly 2–50 GB.
 * - Support ZIP64 (archives and entries over 4 GB, more than 65,535 entries).
 * - Never modify the source archive.
 * - Expose entry contents as streams so large videos can be piped to disk.
 */

export interface ArchiveEntry {
  readonly archiveId: string;
  /** Full path inside the archive, e.g. `Takeout/Google Photos/Photos from 2021/IMG_0001.jpg`. */
  readonly path: string;
  readonly uncompressedSize: number;
  readonly compressedSize: number;
  readonly isDirectory: boolean;
  /**
   * The ZIP entry's own modification time. Reflects when Google built the
   * export — NOT a capture date. Never use it to choose a year folder.
   */
  readonly zipModifiedAt: number | null;
}

export interface ArchiveIndex {
  readonly archiveId: string;
  readonly entryCount: number;
  readonly totalUncompressedBytes: number;
}

export interface ArchiveReader {
  /** Enumerate entries without decompressing their contents. */
  listEntries(archive: SelectedArchive, options?: ProcessingOptions): AsyncIterable<ArchiveEntry>;

  /** Open one entry's decompressed contents as a stream. */
  openEntry(
    archive: SelectedArchive,
    entry: ArchiveEntry,
    options?: Pick<ProcessingOptions, 'signal'>,
  ): Promise<ReadableStream<Uint8Array>>;
}
