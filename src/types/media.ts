export type MediaKind = 'image' | 'video';

/**
 * Where a capture-date candidate came from. Listed in the order the resolver
 * prefers them (see services/metadata/date-resolution.ts).
 *
 * Deliberately NOT sources: the Takeout folder name ("Photos from 2021"),
 * file modification times and download/extraction dates.
 */
export type DateSource =
  /** `photoTakenTime.timestamp` in the file's own Google Photos sidecar. */
  | 'sidecar-photo-taken'
  /** `photoTakenTime.timestamp` of a companion (edited copy, motion/live photo). */
  | 'companion-photo-taken'
  /** A date pattern in the filename, e.g. `IMG_20210314_093000.jpg`. */
  | 'filename'
  /** `creationTime.timestamp` in the sidecar: when the item was added to Google Photos, not when it was taken. */
  | 'sidecar-creation-time';

export type DateConfidence = 'high' | 'medium' | 'low';

export interface DateCandidate {
  readonly source: DateSource;
  /** Epoch milliseconds. For filename dates this is the wall-clock time interpreted in the scanning device's time zone. */
  readonly timestamp: number;
  /** Calendar year the item belongs to (local time for epoch timestamps, as written for filenames). */
  readonly year: number;
  /** `second` for full timestamps, `day` for date-only filenames such as `IMG-20220415-WA0007.jpg`. */
  readonly precision: 'second' | 'day';
  /** The original value as found: the timestamp string from JSON, or the matched filename fragment. */
  readonly raw: string;
}

export interface DateResolution {
  readonly status: 'resolved' | 'unknown';
  readonly source: DateSource | null;
  readonly confidence: DateConfidence | null;
  readonly timestamp: number | null;
  readonly year: number | null;
  /** Original value of the chosen candidate (see DateCandidate.raw). */
  readonly original: string | null;
  /** Every valid candidate found, best first, so later phases can re-resolve without rescanning. */
  readonly candidates: readonly DateCandidate[];
}
