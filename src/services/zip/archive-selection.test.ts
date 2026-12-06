import { describe, expect, it } from 'vitest';
import type { ArchiveCandidate } from '@/types';
import {
  findMissingTakeoutParts,
  isZipFileName,
  mergeArchiveSelection,
  parseTakeoutArchiveName,
  totalArchiveBytes,
} from './archive-selection';

function candidate(name: string, size = 1000, lastModified = 1): ArchiveCandidate {
  return { name, size, lastModified, source: { kind: 'file', file: {} as File } };
}

let counter = 0;
const nextId = () => `id-${++counter}`;

describe('parseTakeoutArchiveName', () => {
  it('parses the standard Takeout pattern', () => {
    expect(parseTakeoutArchiveName('takeout-20240315T081237Z-001.zip')).toEqual({
      exportId: '20240315T081237Z',
      part: 1,
    });
  });

  it('parses the multi-export variant', () => {
    expect(parseTakeoutArchiveName('takeout-20240315T081237Z-2-014.zip')).toEqual({
      exportId: '20240315T081237Z-2',
      part: 14,
    });
  });

  it('is case-insensitive on prefix and extension', () => {
    expect(parseTakeoutArchiveName('Takeout-20240315T081237Z-003.ZIP')?.part).toBe(3);
  });

  it('returns null for other names', () => {
    expect(parseTakeoutArchiveName('photos.zip')).toBeNull();
    expect(parseTakeoutArchiveName('takeout-20240315T081237Z-001.zip.part')).toBeNull();
  });
});

describe('isZipFileName', () => {
  it('accepts .zip in any case', () => {
    expect(isZipFileName('a.zip')).toBe(true);
    expect(isZipFileName('A.ZIP')).toBe(true);
    expect(isZipFileName('a.tgz')).toBe(false);
  });
});

describe('mergeArchiveSelection', () => {
  it('adds valid archives and sorts Takeout parts numerically', () => {
    const result = mergeArchiveSelection(
      [],
      [
        candidate('takeout-20240315T081237Z-010.zip'),
        candidate('takeout-20240315T081237Z-002.zip'),
        candidate('other.zip'),
      ],
      nextId,
    );
    expect(result.added).toBe(3);
    expect(result.rejected).toEqual([]);
    expect(result.archives.map((a) => a.name)).toEqual([
      'takeout-20240315T081237Z-002.zip',
      'takeout-20240315T081237Z-010.zip',
      'other.zip',
    ]);
  });

  it('rejects non-ZIP, empty and duplicate files', () => {
    const first = mergeArchiveSelection([], [candidate('a.zip')], nextId);
    const second = mergeArchiveSelection(
      first.archives,
      [candidate('a.zip'), candidate('notes.txt'), candidate('empty.zip', 0)],
      nextId,
    );
    expect(second.added).toBe(0);
    expect(second.rejected).toEqual([
      { name: 'a.zip', reason: 'duplicate' },
      { name: 'notes.txt', reason: 'not-zip' },
      { name: 'empty.zip', reason: 'empty' },
    ]);
  });

  it('treats same name with different size as a different archive', () => {
    const first = mergeArchiveSelection([], [candidate('a.zip', 10)], nextId);
    const second = mergeArchiveSelection(first.archives, [candidate('a.zip', 20)], nextId);
    expect(second.added).toBe(1);
  });

  it('does not mutate the current selection', () => {
    const current = mergeArchiveSelection([], [candidate('a.zip')], nextId).archives;
    const snapshot = [...current];
    mergeArchiveSelection(current, [candidate('b.zip')], nextId);
    expect(current).toEqual(snapshot);
  });
});

describe('findMissingTakeoutParts', () => {
  it('reports gaps within an export', () => {
    const { archives } = mergeArchiveSelection(
      [],
      ['001', '002', '005'].map((p) => candidate(`takeout-20240315T081237Z-${p}.zip`)),
      nextId,
    );
    expect(findMissingTakeoutParts(archives)).toEqual([{ exportId: '20240315T081237Z', parts: [3, 4] }]);
  });

  it('reports nothing for a contiguous selection', () => {
    const { archives } = mergeArchiveSelection(
      [],
      ['001', '002'].map((p) => candidate(`takeout-20240315T081237Z-${p}.zip`)),
      nextId,
    );
    expect(findMissingTakeoutParts(archives)).toEqual([]);
  });
});

describe('totalArchiveBytes', () => {
  it('sums archive sizes', () => {
    const { archives } = mergeArchiveSelection([], [candidate('a.zip', 5), candidate('b.zip', 7)], nextId);
    expect(totalArchiveBytes(archives)).toBe(12);
  });
});
