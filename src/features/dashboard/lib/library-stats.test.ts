import { describe, expect, it } from 'vitest';
import type { OrganiseCounts, OrganiseSession, ScanSession } from '@/types';
import { deriveLibraryStats } from './library-stats';

const COUNTS: OrganiseCounts = {
  totalFiles: 1540,
  totalBytes: 14_000_000_000,
  copiedFiles: 1538,
  copiedImages: 1224,
  copiedVideos: 314,
  copiedBytes: 13_990_000_000,
  skippedFiles: 0,
  failedFiles: 2,
  pendingFiles: 0,
  renamedFiles: 0,
};

const handle = {} as FileSystemDirectoryHandle;

function run(overrides: Partial<OrganiseSession>): OrganiseSession {
  return {
    id: 'o1',
    kind: 'organise',
    scanSessionId: 's1',
    createdAt: Date.UTC(2026, 11, 6, 10),
    updatedAt: Date.UTC(2026, 11, 6, 11),
    finishedAt: Date.UTC(2026, 11, 6, 11),
    status: 'completed-with-errors',
    sourceName: 'Takeout Export',
    destinationName: 'Backup',
    sourceHandle: handle,
    destinationHandle: handle,
    verification: 'size',
    conflictPolicy: 'keep-both',
    counts: COUNTS,
    years: [
      { year: 2022, imageCount: 1074, videoCount: 279, fileCount: 1353, bytes: 1 },
      { year: 2021, imageCount: 145, videoCount: 35, fileCount: 180, bytes: 1 },
      { year: 2020, imageCount: 5, videoCount: 0, fileCount: 5, bytes: 1 },
    ],
    stopReason: null,
    errorMessage: null,
    ...overrides,
  };
}

const scan = { id: 's1', kind: 'scan', status: 'completed', createdAt: 1 } as ScanSession;

describe('deriveLibraryStats', () => {
  it('returns empty values (never zeros or fake numbers) when there is no history', () => {
    const stats = deriveLibraryStats([]);
    expect(stats).toHaveLength(6);
    expect(stats.every((s) => s.value === null && s.detail === null)).toBe(true);
  });

  it('shows nothing from scans alone: totals only come from copied files', () => {
    expect(deriveLibraryStats([scan]).every((s) => s.value === null)).toBe(true);
  });

  it('uses the latest organisation run that copied files', () => {
    const byKey = Object.fromEntries(deriveLibraryStats([run({}), scan]).map((s) => [s.key, s]));
    expect(byKey.files?.value).toBe('1,538');
    expect(byKey.images?.value).toBe('1,224');
    expect(byKey.videos?.value).toBe('314');
    expect(byKey.storage?.value).toBe('14.0 GB');
    expect(byKey.years).toMatchObject({ value: '3', detail: '2020–2022' });
    expect(byKey.lastBackup?.value).toBe('Completed with errors');
  });

  it('keeps totals from the last successful run when a newer one was cancelled', () => {
    const cancelled = run({ id: 'o2', status: 'cancelled', createdAt: Date.UTC(2026, 11, 7), counts: { ...COUNTS, copiedFiles: 10 } });
    const byKey = Object.fromEntries(deriveLibraryStats([cancelled, run({})]).map((s) => [s.key, s.value]));
    expect(byKey).toMatchObject({ files: '1,538', lastBackup: 'Cancelled' });
  });
});
