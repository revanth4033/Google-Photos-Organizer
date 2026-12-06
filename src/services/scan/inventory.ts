import type {
  DuplicateNameGroup,
  ScanIssue,
  ScannedJson,
  ScannedMedia,
  ScanSummary,
  UnsupportedFile,
  YearSummary,
} from '@/types';

/** Year-by-year totals, newest first, with Unknown Date (year null) last. */
export function summariseYears(media: readonly ScannedMedia[]): YearSummary[] {
  const byYear = new Map<number | null, { imageCount: number; videoCount: number; bytes: number }>();
  for (const m of media) {
    const year = m.date.year;
    const entry = byYear.get(year) ?? { imageCount: 0, videoCount: 0, bytes: 0 };
    if (m.kind === 'image') entry.imageCount += 1;
    else entry.videoCount += 1;
    entry.bytes += m.size;
    byYear.set(year, entry);
  }
  return [...byYear.entries()]
    .map(([year, e]) => ({ year, ...e, fileCount: e.imageCount + e.videoCount }))
    .sort((a, b) => (a.year === null ? 1 : b.year === null ? -1 : b.year - a.year));
}

export interface InventoryParts {
  readonly media: readonly ScannedMedia[];
  readonly json: readonly ScannedJson[];
  readonly unsupported: readonly UnsupportedFile[];
  readonly issues: readonly ScanIssue[];
  readonly duplicates: readonly DuplicateNameGroup[];
  readonly ignoredCount: number;
  readonly directoryCount: number;
  readonly fileCount: number;
}

/** Every figure is counted from the scanned records; nothing is estimated. */
export function summariseInventory(parts: InventoryParts, years: readonly YearSummary[]): ScanSummary {
  const { media, json, unsupported, issues, duplicates } = parts;
  let imageCount = 0;
  let mediaBytes = 0;
  let mediaWithSidecar = 0;
  let mediaWithCompanionMetadata = 0;
  let unknownDateCount = 0;
  let lowConfidenceDateCount = 0;
  let folderYearMismatchCount = 0;

  for (const m of media) {
    if (m.kind === 'image') imageCount += 1;
    mediaBytes += m.size;
    if (m.metadataStatus === 'sidecar') mediaWithSidecar += 1;
    else if (m.metadataStatus === 'companion') mediaWithCompanionMetadata += 1;
    if (m.date.status === 'unknown') unknownDateCount += 1;
    if (m.date.confidence === 'low') lowConfidenceDateCount += 1;
    if (m.folderYear !== null && m.date.year !== null && m.folderYear !== m.date.year) folderYearMismatchCount += 1;
  }

  return {
    imageCount,
    videoCount: media.length - imageCount,
    mediaCount: media.length,
    mediaBytes,

    jsonCount: json.length,
    jsonMatched: json.filter((j) => j.status === 'matched').length,
    jsonUnmatched: json.filter((j) => j.status === 'unmatched').length,
    jsonNotMediaMetadata: json.filter((j) => j.status === 'not-media-metadata').length,
    jsonInvalid: json.filter((j) => j.kind === 'invalid').length,

    mediaWithSidecar,
    mediaWithCompanionMetadata,
    mediaWithoutMetadata: media.length - mediaWithSidecar - mediaWithCompanionMetadata,

    duplicateNameGroups: duplicates.length,
    duplicateNameFiles: duplicates.reduce((sum, g) => sum + g.files.length, 0),

    unknownDateCount,
    lowConfidenceDateCount,
    folderYearMismatchCount,
    yearCount: years.filter((y) => y.year !== null).length,

    unsupportedCount: unsupported.length,
    ignoredCount: parts.ignoredCount,
    unreadableCount: issues.filter((i) => i.kind === 'file-unreadable' || i.kind === 'directory-unreadable').length,
    issueCount: issues.length,

    directoryCount: parts.directoryCount,
    fileCount: parts.fileCount,
  };
}
