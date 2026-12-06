import type { OrganiseCounts, OrganiseItem, OrganiseYearSummary } from '@/types';

/** Totals counted from per-file records. Only `verified` items count as copied. */
export function countItems(items: readonly OrganiseItem[]): OrganiseCounts {
  let totalBytes = 0;
  let copiedFiles = 0;
  let copiedImages = 0;
  let copiedBytes = 0;
  let skippedFiles = 0;
  let failedFiles = 0;
  let renamedFiles = 0;
  for (const item of items) {
    totalBytes += item.size;
    if (item.status === 'verified') {
      copiedFiles += 1;
      copiedBytes += item.size;
      if (item.kind === 'image') copiedImages += 1;
      if (item.renamed) renamedFiles += 1;
    } else if (item.status === 'skipped') skippedFiles += 1;
    else if (item.status === 'failed') failedFiles += 1;
  }
  return {
    totalFiles: items.length,
    totalBytes,
    copiedFiles,
    copiedImages,
    copiedVideos: copiedFiles - copiedImages,
    copiedBytes,
    skippedFiles,
    failedFiles,
    pendingFiles: items.length - copiedFiles - skippedFiles - failedFiles,
    renamedFiles,
  };
}

/**
 * Per-year totals, newest first, Unknown Date last. By default counts every
 * planned item (for the preview); with `onlyCopied`, only verified copies.
 */
export function summariseItemYears(items: readonly OrganiseItem[], onlyCopied = false): OrganiseYearSummary[] {
  const byYear = new Map<number | null, { imageCount: number; videoCount: number; bytes: number }>();
  for (const item of items) {
    if (onlyCopied && item.status !== 'verified') continue;
    const entry = byYear.get(item.year) ?? { imageCount: 0, videoCount: 0, bytes: 0 };
    if (item.kind === 'image') entry.imageCount += 1;
    else entry.videoCount += 1;
    entry.bytes += item.size;
    byYear.set(item.year, entry);
  }
  return [...byYear.entries()]
    .map(([year, e]) => ({ year, ...e, fileCount: e.imageCount + e.videoCount }))
    .sort((a, b) => (a.year === null ? 1 : b.year === null ? -1 : b.year - a.year));
}
