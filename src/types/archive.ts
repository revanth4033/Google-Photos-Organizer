/**
 * Where a selected archive's bytes can be read from.
 *
 * - `handle`: chosen via the File System Access API (`showOpenFilePicker`).
 *   Lets us re-check the file later without asking the user again.
 * - `file`: chosen via a classic `<input type="file">` (fallback path).
 *
 * Neither variant holds the archive's contents in memory — a `File` is a
 * lazy reference to data on disk. Archives are never persisted.
 */
export type ArchiveSource =
  | { readonly kind: 'handle'; readonly handle: FileSystemFileHandle }
  | { readonly kind: 'file'; readonly file: File };

/** Information parsed from a Google Takeout archive filename, when it matches the known pattern. */
export interface TakeoutArchiveName {
  /** Identifies one Takeout export, e.g. `20240315T081237Z` or `20240315T081237Z-2`. */
  readonly exportId: string;
  /** 1-based part number within the export (`-001` → 1). */
  readonly part: number;
}

/** A ZIP archive the user has selected for the current backup. */
export interface SelectedArchive {
  readonly id: string;
  readonly name: string;
  readonly size: number;
  /** File modification time (epoch ms). Not a media capture date. */
  readonly lastModified: number;
  readonly source: ArchiveSource;
  /** Null when the filename doesn't follow the Takeout naming convention. */
  readonly takeout: TakeoutArchiveName | null;
}

/** An archive candidate before it has been validated and assigned an id. */
export type ArchiveCandidate = Omit<SelectedArchive, 'id' | 'takeout'>;

export type ArchiveRejectionReason = 'not-zip' | 'empty' | 'duplicate';

export interface ArchiveRejection {
  readonly name: string;
  readonly reason: ArchiveRejectionReason;
}
