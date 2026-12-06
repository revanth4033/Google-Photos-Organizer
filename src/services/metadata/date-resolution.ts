import type { DateCandidate, DateConfidence, DateResolution, DateSource } from '@/types';
import { parseFilenameDate } from './filename-date';
import type { TakeoutTimestamp } from './sidecar-content';

/**
 * Capture-date resolution. Kept separate from scanning so Phase 03 can add
 * sources (EXIF, video container metadata) without touching the scanner:
 * add a candidate source here and give it a place in DATE_SOURCE_PRIORITY.
 *
 * Current priority:
 *   1. sidecar photoTakenTime        high    Google's recorded capture time
 *   2. companion photoTakenTime      medium  from an edited original / motion / live photo
 *   3. filename date                 medium  camera/app naming, local wall-clock time
 *   4. sidecar creationTime          low     upload time; may be years after capture
 *   5. Unknown Date
 *
 * Never used: the `Photos from YYYY` folder name, file modification times,
 * extraction or download dates.
 */

export const DATE_SOURCE_PRIORITY: readonly DateSource[] = [
  'sidecar-photo-taken',
  'companion-photo-taken',
  'filename',
  'sidecar-creation-time',
];

export const DATE_SOURCE_CONFIDENCE: Readonly<Record<DateSource, DateConfidence>> = {
  'sidecar-photo-taken': 'high',
  'companion-photo-taken': 'medium',
  filename: 'medium',
  'sidecar-creation-time': 'low',
};

export interface DateInputs {
  readonly fileName: string;
  readonly sidecarPhotoTaken: TakeoutTimestamp | null;
  readonly sidecarCreation: TakeoutTimestamp | null;
  readonly companionPhotoTaken: TakeoutTimestamp | null;
}

/**
 * Calendar year of an epoch timestamp in the scanning device's time zone.
 * Google stores UTC; using local time keeps a photo taken at 00:30 on
 * 1 January (local) in the new year rather than the old one.
 */
export function localYear(timestamp: number): number {
  return new Date(timestamp).getFullYear();
}

function fromTakeout(source: DateSource, value: TakeoutTimestamp | null): DateCandidate | null {
  if (value?.timestampMs == null) return null;
  return {
    source,
    timestamp: value.timestampMs,
    year: localYear(value.timestampMs),
    precision: 'second',
    raw: value.raw,
  };
}

export function collectDateCandidates(inputs: DateInputs, now: number = Date.now()): DateCandidate[] {
  const candidates = [
    fromTakeout('sidecar-photo-taken', inputs.sidecarPhotoTaken),
    fromTakeout('companion-photo-taken', inputs.companionPhotoTaken),
    parseFilenameDate(inputs.fileName, now),
    fromTakeout('sidecar-creation-time', inputs.sidecarCreation),
  ].filter((c): c is DateCandidate => c !== null);
  return candidates.sort((a, b) => DATE_SOURCE_PRIORITY.indexOf(a.source) - DATE_SOURCE_PRIORITY.indexOf(b.source));
}

export function resolveCaptureDate(candidates: readonly DateCandidate[]): DateResolution {
  const best = [...candidates].sort(
    (a, b) => DATE_SOURCE_PRIORITY.indexOf(a.source) - DATE_SOURCE_PRIORITY.indexOf(b.source),
  )[0];
  if (!best) {
    return { status: 'unknown', source: null, confidence: null, timestamp: null, year: null, original: null, candidates: [] };
  }
  return {
    status: 'resolved',
    source: best.source,
    confidence: DATE_SOURCE_CONFIDENCE[best.source],
    timestamp: best.timestamp,
    year: best.year,
    original: best.raw,
    candidates,
  };
}
