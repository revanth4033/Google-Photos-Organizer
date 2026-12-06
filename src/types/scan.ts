import type { DateResolution, MediaKind } from './media';

/**
 * Domain types for the Phase 02 folder scan. A scan is read-only: it lists
 * the extracted Takeout folder, reads the small JSON sidecars, and records
 * what it found. Media file contents are never read.
 *
 * Paths are `/`-joined and relative to the folder the user selected,
 * e.g. `Takeout 2/Google Photos/Photos from 2021/IMG_0001.jpg`.
 * `libraryPath` is the same path relative to the `Google Photos` folder
 * inside each extracted archive (`Photos from 2021/IMG_0001.jpg`). Google
 * splits one library across several archives, and a sidecar can sit in a
 * different archive from its media file, so matching uses `libraryPath`.
 */

/** How a sidecar JSON was paired with its media file. */
export type SidecarMatchMethod =
  /** The sidecar's name, minus its metadata suffix, is the media filename. */
  | 'exact'
  /** As `exact`, ignoring letter case. */
  | 'case-insensitive'
  /** Takeout's `(1)` duplicate counter moved into place: `a.jpg.supplemental-metadata(1).json` → `a(1).jpg`. */
  | 'duplicate-counter'
  /** The sidecar's `title` field names the media file. */
  | 'title'
  /** The sidecar name is a truncated prefix of exactly one media filename in the same folder. */
  | 'truncated-name';

/** Why a media file without its own sidecar may share another file's metadata. */
export type CompanionReason = 'edited-copy' | 'motion-photo' | 'live-photo';

export type MediaMetadataStatus = 'sidecar' | 'companion' | 'none';

export interface ScannedMedia {
  readonly path: string;
  readonly libraryPath: string;
  /** Original filename, exactly as on disk (Unicode and emoji preserved). */
  readonly name: string;
  /** Lower-case extension without the dot. */
  readonly extension: string;
  readonly kind: MediaKind;
  readonly size: number;
  /** File modification time (epoch ms). Recorded for change detection only; never used as a capture date. */
  readonly lastModified: number;
  /** Year in a Takeout folder name such as `Photos from 2021`. A hint only, never used to date the file. */
  readonly folderYear: number | null;
  readonly metadataStatus: MediaMetadataStatus;
  readonly sidecarPath: string | null;
  readonly matchMethod: SidecarMatchMethod | null;
  /** True when the matched sidecar could not be parsed. */
  readonly sidecarInvalid: boolean;
  readonly companionPath: string | null;
  readonly companionReason: CompanionReason | null;
  readonly date: DateResolution;
}

export type JsonFileKind =
  /** A per-item Google Photos sidecar (has photoTakenTime / creationTime / title …). */
  | 'media-sidecar'
  /** Album-level metadata such as `metadata.json`. */
  | 'album-metadata'
  /** Other Takeout JSON, e.g. `shared_album_comments.json`. */
  | 'other'
  /** Not valid JSON. */
  | 'invalid'
  /** Could not be read, or too large to be a sidecar. */
  | 'unreadable';

export type JsonMatchStatus =
  | 'matched'
  /** Looks like a media sidecar but no media file was found for it. */
  | 'unmatched'
  /** Not per-item media metadata, so there is nothing to match. */
  | 'not-media-metadata';

export interface ScannedJson {
  readonly path: string;
  readonly libraryPath: string;
  readonly name: string;
  readonly size: number;
  readonly kind: JsonFileKind;
  readonly status: JsonMatchStatus;
  readonly matchMethod: SidecarMatchMethod | null;
  /** Paths of the media file(s) this sidecar describes. */
  readonly matchedMediaPaths: readonly string[];
  /** The `title` field, when present. */
  readonly title: string | null;
  /** Raw `photoTakenTime.timestamp` value, when present. */
  readonly photoTakenTimestamp: string | null;
}

export interface UnsupportedFile {
  readonly path: string;
  readonly name: string;
  readonly extension: string;
}

export type ScanIssueKind =
  | 'directory-unreadable'
  | 'file-unreadable'
  | 'json-invalid'
  | 'json-unreadable'
  | 'json-too-large';

export interface ScanIssue {
  readonly kind: ScanIssueKind;
  readonly path: string;
  /** Normalised error code, e.g. `permission-denied`, `not-found`, `invalid-json`. */
  readonly code: string;
  readonly message: string;
}

/** Files sharing a name (case-insensitive) in different folders. Not necessarily identical content. */
export interface DuplicateNameGroup {
  readonly name: string;
  readonly files: readonly { readonly path: string; readonly size: number }[];
  /** True when every file in the group has the same byte size: a hint, not proof, of identical content. */
  readonly sameSize: boolean;
}

export interface YearSummary {
  /** Null for the Unknown Date category. */
  readonly year: number | null;
  readonly imageCount: number;
  readonly videoCount: number;
  readonly fileCount: number;
  readonly bytes: number;
}

export interface ScanSummary {
  readonly imageCount: number;
  readonly videoCount: number;
  readonly mediaCount: number;
  readonly mediaBytes: number;

  readonly jsonCount: number;
  readonly jsonMatched: number;
  readonly jsonUnmatched: number;
  /** Album metadata and other Takeout JSON that does not describe a single media file. */
  readonly jsonNotMediaMetadata: number;
  /** Included in the counts above as well. */
  readonly jsonInvalid: number;

  readonly mediaWithSidecar: number;
  readonly mediaWithCompanionMetadata: number;
  readonly mediaWithoutMetadata: number;

  readonly duplicateNameGroups: number;
  readonly duplicateNameFiles: number;

  readonly unknownDateCount: number;
  /** Dated only from the Google Photos upload time (`creationTime`). */
  readonly lowConfidenceDateCount: number;
  /** Resolved year differs from the `Photos from YYYY` folder the file was in. */
  readonly folderYearMismatchCount: number;
  readonly yearCount: number;

  readonly unsupportedCount: number;
  /** Operating-system files such as `.DS_Store`. */
  readonly ignoredCount: number;
  readonly unreadableCount: number;
  readonly issueCount: number;

  readonly directoryCount: number;
  readonly fileCount: number;
}

export interface ScanResult {
  readonly rootName: string;
  readonly startedAt: number;
  readonly finishedAt: number;
  readonly summary: ScanSummary;
  /** Newest year first; Unknown Date last. */
  readonly years: readonly YearSummary[];
  readonly media: readonly ScannedMedia[];
  readonly json: readonly ScannedJson[];
  readonly unsupported: readonly UnsupportedFile[];
  readonly issues: readonly ScanIssue[];
  readonly duplicates: readonly DuplicateNameGroup[];
}

export type ScanPhase = 'discovering' | 'matching' | 'finalising';

export interface ScanProgress {
  readonly phase: ScanPhase;
  readonly directoriesScanned: number;
  readonly filesFound: number;
  readonly mediaFound: number;
  readonly jsonFound: number;
  readonly mediaBytes: number;
  readonly issueCount: number;
  /** Folder currently being listed, relative to the selected folder. */
  readonly currentPath: string | null;
  readonly elapsedMs: number;
}

export type ScanSessionStatus = 'scanning' | 'completed' | 'failed' | 'cancelled' | 'interrupted';

/** A scan session, persisted in IndexedDB and listed in Activity. */
export interface ScanSession {
  readonly id: string;
  readonly kind: 'scan';
  readonly createdAt: number;
  /** Refreshed while scanning; a stale value means the tab was closed mid-scan. */
  readonly updatedAt: number;
  readonly finishedAt: number | null;
  readonly status: ScanSessionStatus;
  readonly sourceName: string;
  readonly destinationName: string;
  readonly progress: ScanProgress | null;
  readonly summary: ScanSummary | null;
  readonly years: readonly YearSummary[];
  /** True once the full inventory has been stored and can be reopened. */
  readonly hasResults: boolean;
  readonly errorMessage: string | null;
}
