import type { MediaKind } from './media';

/**
 * Domain types for Phase 03: copying scanned media into
 * `<destination>/Google Photos Backup/<year | Unknown Date>/<Images | Videos>/`.
 *
 * Copying never moves, renames or deletes anything in the source, and never
 * overwrites anything in the destination.
 */

/** What to do when a file with the target name already exists in the destination. Overwriting is never an option. */
export type ConflictPolicy =
  /** Save the new copy under a numbered name, e.g. `IMG_1234 (1).jpg`. */
  | 'keep-both'
  /** Compare content (size and SHA-256); skip only if byte-identical, otherwise keep both. */
  | 'skip-if-identical';

/**
 * - `size`: after each copy, confirm the destination file exists and has the source's byte size.
 * - `checksum`: additionally hash the source while copying and re-read the destination to compare SHA-256 digests.
 */
export type VerificationLevel = 'size' | 'checksum';

export type OrganiseItemStatus =
  /** Not attempted yet. */
  | 'pending'
  /** A copy was started; it may not have finished (the tab may have closed). */
  | 'copying'
  /** Written and verified. The only status that counts as "copied". */
  | 'verified'
  /** Deliberately not copied (an identical file was already in the destination). */
  | 'skipped'
  | 'failed';

export interface OrganiseItemError {
  /** Normalised code, e.g. `not-found`, `permission-denied`, `no-space`, `size-mismatch`, `checksum-mismatch`, `source-changed`. */
  readonly code: string;
  readonly message: string;
}

/** One planned copy, persisted per file so progress survives a closed tab. */
export interface OrganiseItem {
  readonly sessionId: string;
  /** Position in the plan (stable). */
  readonly index: number;
  /** Source path relative to the selected Takeout folder. */
  readonly sourcePath: string;
  readonly name: string;
  readonly kind: MediaKind;
  readonly size: number;
  /** Resolved local capture year from the scan, or null for Unknown Date. */
  readonly year: number | null;
  /** Folder segments under the destination, e.g. `['Google Photos Backup', '2022', 'Images']`. */
  readonly targetFolder: readonly string[];
  /** The file name the copy is (or will be) written under. Differs from `name` only after a collision. */
  readonly targetName: string;
  /** True when a numbered suffix was needed because the name was taken. */
  readonly renamed: boolean;
  /** True when the original name already existed in the destination before this operation. */
  readonly existedInDestination: boolean;
  readonly status: OrganiseItemStatus;
  readonly skipReason: 'identical-exists' | null;
  readonly error: OrganiseItemError | null;
  /** Hex SHA-256 chunk-list digest, when checksum verification ran. */
  readonly checksum: string | null;
  readonly attempts: number;
  readonly updatedAt: number;
}

export interface OrganiseYearSummary {
  readonly year: number | null;
  readonly imageCount: number;
  readonly videoCount: number;
  readonly fileCount: number;
  readonly bytes: number;
}

export interface OrganiseCounts {
  readonly totalFiles: number;
  readonly totalBytes: number;
  /** Verified copies. */
  readonly copiedFiles: number;
  readonly copiedImages: number;
  readonly copiedVideos: number;
  readonly copiedBytes: number;
  readonly skippedFiles: number;
  readonly failedFiles: number;
  /** Not yet attempted, or interrupted mid-copy. */
  readonly pendingFiles: number;
  /** Copies saved under a numbered name because of a collision. */
  readonly renamedFiles: number;
}

export type OrganisePhase = 'preparing' | 'copying' | 'final-check';

export interface OrganiseProgress extends OrganiseCounts {
  readonly phase: OrganisePhase;
  /** Bytes handled, including partially copied files in flight. */
  readonly bytesDone: number;
  readonly currentFile: string | null;
  /** e.g. `2022 · Images`. */
  readonly currentFolder: string | null;
  readonly elapsedMs: number;
  /** Null until enough data exists for a reliable estimate. */
  readonly etaMs: number | null;
}

export type OrganiseSessionStatus =
  | 'running'
  /** Every file was copied (or deliberately skipped) and verified. */
  | 'completed'
  /** Finished, but some files failed. */
  | 'completed-with-errors'
  | 'cancelled'
  /** Stopped by a condition affecting every file (access lost, disk full). Resumable. */
  | 'stopped'
  /** The tab closed or crashed mid-run. Resumable. */
  | 'interrupted';

export type OrganiseStopReason = 'source-permission' | 'destination-permission' | 'no-space' | 'destination-error' | 'unknown';

/** An organisation run, persisted in IndexedDB and listed in Activity. */
export interface OrganiseSession {
  readonly id: string;
  readonly kind: 'organise';
  /** The scan whose inventory is being organised. */
  readonly scanSessionId: string;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly finishedAt: number | null;
  readonly status: OrganiseSessionStatus;
  readonly sourceName: string;
  readonly destinationName: string;
  /** Kept so an interrupted run can be resumed after a reload. */
  readonly sourceHandle: FileSystemDirectoryHandle;
  readonly destinationHandle: FileSystemDirectoryHandle;
  readonly verification: VerificationLevel;
  readonly conflictPolicy: ConflictPolicy;
  readonly counts: OrganiseCounts;
  /** Verified copies per year. */
  readonly years: readonly OrganiseYearSummary[];
  readonly stopReason: OrganiseStopReason | null;
  readonly errorMessage: string | null;
}
