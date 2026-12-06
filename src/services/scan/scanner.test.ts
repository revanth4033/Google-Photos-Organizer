import { beforeAll, describe, expect, it } from 'vitest';
import { FileAccessError } from '@/lib/filesystem/errors';
import type { ScannedMedia, ScanProgress, ScanResult } from '@/types';
import { scanTakeoutFolder } from './scanner';
import {
  createFakeDirectory,
  failingDirectory,
  failingFile,
  mediaFile,
  sidecarFile,
  textFile,
  type FakeTree,
} from './testing/fake-fs';

/** Noon UTC on a mid-month day, in epoch seconds: the same calendar year in every time zone. */
const t = (year: number, month: number, day = 15) => Date.UTC(year, month - 1, day, 12) / 1000;

const SUPP = '.supplemental-metadata.json';

/**
 * Mirrors the structure of a real multi-part export after extraction: four
 * archives under one parent, sidecars often in a different archive from
 * their media, plus the awkward cases Takeout produces.
 */
const TAKEOUT: FakeTree = {
  Takeout: {
    '.DS_Store': mediaFile(10),
    'Google Photos': {
      'Photos from 2021': {
        'IMG_20210314_093000.jpg': mediaFile(2000),
        'beach🌊.mp4': mediaFile(5000),
        'IMG_20210418_160500.jpg': mediaFile(1500), // no sidecar anywhere
      },
    },
  },
  'Takeout 2': {
    'Google Photos': {
      'Photos from 2021': {
        [`IMG_20210314_093000.jpg${SUPP}`]: sidecarFile('IMG_20210314_093000.jpg', t(2021, 8, 22)),
        [`beach🌊.mp4${SUPP}`]: sidecarFile('beach🌊.mp4', t(2021, 12)),
        [`orphan.jpg${SUPP}`]: sidecarFile('orphan.jpg', t(2021, 5)),
        'IMG_LEGACY.jpeg': mediaFile(700),
        'IMG_LEGACY.jpeg.json': sidecarFile('IMG_LEGACY.jpeg', t(2021, 3)),
      },
      'Photos from 2022': {
        'VID_20220306_141000.mp4': mediaFile(3000),
        [`VID_20220306_141000.mp4${SUPP}`]: sidecarFile('VID_20220306_141000.mp4', t(2022, 2, 5)),
        'VID_20220306_141000.mp4.supplemental-metadata(1).json': sidecarFile('VID_20220306_141000.mp4', t(2022, 2, 6)),
        'IMG_0101.HEIC': mediaFile(900),
        [`IMG_0101.HEIC${SUPP}`]: sidecarFile('IMG_0101.HEIC', t(2022, 1, 10)),
        'IMG_0101.MOV': mediaFile(4000),
        'PXL_20220704_181500123.MP.jpg': mediaFile(800),
        [`PXL_20220704_181500123.MP.jpg${SUPP}`]: sidecarFile('PXL_20220704_181500123.MP.jpg', t(2022, 6, 12)),
        'Screenshot_2022-09-03-10-20-30-100_com.google.android.apps.photos.jpg': mediaFile(600),
        'Screenshot_2022-09-03-10-20-30-100_com.google.android.apps.photos.jpg.supplemental-metad.json': sidecarFile(
          'Screenshot_2022-09-03-10-20-30-100_com.google.android.apps.photos.jpg',
          t(2022, 6, 12),
        ),
        'broken.jpg': mediaFile(100),
        [`broken.jpg${SUPP}`]: textFile('{"title": "broken.jpg", "photoTakenTime": {'),
        'sticker.webp': mediaFile(50),
        'IMG-20220415-WA0007.jpeg': mediaFile(300),
        'upload-only.png': mediaFile(200),
        [`upload-only.png${SUPP}`]: textFile(
          JSON.stringify({ title: 'upload-only.png', creationTime: { timestamp: String(t(2022, 3)) } }),
        ),
        'shared_album_comments.json': textFile(JSON.stringify({ sharedAlbumComments: [] })),
      },
    },
  },
  'Takeout 3': {
    'archive_browser.html': textFile('<html></html>'),
    'Google Photos': {
      'Photos from 2022': {
        'VID_20220306_141000(1).mp4': mediaFile(3100),
        'PXL_20220704_181500123.MP': mediaFile(2200),
        'IMG_0101-edited.HEIC': mediaFile(950),
      },
      'Holiday Album': {
        'IMG_20210314_093000.jpg': mediaFile(2000),
        [`IMG_20210314_093000.jpg${SUPP}`]: sidecarFile('IMG_20210314_093000.jpg', t(2021, 8, 22)),
        'metadata.json': textFile(JSON.stringify({ title: 'Holiday Album', description: '', access: 'protected' })),
        'family trip 🎉.mp4': mediaFile(6000),
        [`family trip 🎉.mp4${SUPP}`]: sidecarFile('family trip 🎉.mp4', t(2021, 7)),
      },
    },
  },
  'Takeout Export': {
    Takeout: {
      'Google Photos': {
        'Photos from 2020': {
          'averyveryverylongfilenamethatgoogletruncated_abcdefghijk.jpg': mediaFile(400),
          // Truncated name, and a title the user renamed, so only the prefix can match it.
          'averyveryverylongfilenamethatgoogletruncated_abc.json': sidecarFile('Beach day', t(2020, 5)),
          'IMG_1234.JPG': mediaFile(400),
          [`img_1234.jpg${SUPP}`]: sidecarFile('IMG_1234.JPG', t(2020, 2)),
          'titled.jpg': mediaFile(400),
          'weird-name.json': sidecarFile('titled.jpg', t(2020, 9)),
          'folder-mismatch.jpg': mediaFile(400),
          [`folder-mismatch.jpg${SUPP}`]: sidecarFile('folder-mismatch.jpg', t(2019, 11)),
        },
      },
    },
  },
};

function mediaAt(media: readonly ScannedMedia[], path: string): ScannedMedia {
  const found = media.find((m) => m.path === path);
  if (!found) throw new Error(`No media at ${path}`);
  return found;
}

describe('scanTakeoutFolder — realistic multi-archive export', () => {
  const { root, stats } = createFakeDirectory('Takeout Export', TAKEOUT);
  const progress: ScanProgress[] = [];
  let result: ScanResult;

  beforeAll(async () => {
    result = await scanTakeoutFolder(root, { onProgress: (p) => progress.push(p), progressIntervalMs: 0 });
  });

  it('counts media, JSON and other files exactly', () => {
    const { summary } = result;
    expect(summary).toMatchObject({
      mediaCount: 22,
      imageCount: 16,
      videoCount: 6,
      jsonCount: 19,
      jsonMatched: 16,
      jsonUnmatched: 1,
      jsonNotMediaMetadata: 2,
      jsonInvalid: 1,
      mediaWithSidecar: 16,
      mediaWithCompanionMetadata: 3,
      mediaWithoutMetadata: 3,
      unknownDateCount: 2,
      lowConfidenceDateCount: 1,
      folderYearMismatchCount: 1,
      yearCount: 4,
      duplicateNameGroups: 1,
      duplicateNameFiles: 2,
      unsupportedCount: 1,
      ignoredCount: 1,
      unreadableCount: 0,
      issueCount: 1, // the invalid JSON
      directoryCount: 16,
      fileCount: 43,
    });
    const expectedBytes = 2000 + 5000 + 1500 + 700 + 3000 + 900 + 4000 + 800 + 600 + 100 + 50 + 300 + 200 + 3100 + 2200 + 950 + 2000 + 6000 + 400 * 4;
    expect(result.summary.mediaBytes).toBe(expectedBytes);
  });

  it('never reads media contents and never touches write APIs', () => {
    expect(stats.mediaContentReads).toBe(0);
    expect(stats.jsonReads).toBe(19);
    // Every directory is listed exactly once.
    expect(stats.listings).toBe(16);
  });

  it('matches sidecars that live in a different archive folder', () => {
    const m = mediaAt(result.media, 'Takeout/Google Photos/Photos from 2021/IMG_20210314_093000.jpg');
    expect(m.libraryPath).toBe('Photos from 2021/IMG_20210314_093000.jpg');
    expect(m.sidecarPath).toBe(`Takeout 2/Google Photos/Photos from 2021/IMG_20210314_093000.jpg${SUPP}`);
    expect(m.matchMethod).toBe('exact');
    expect(m.date).toMatchObject({ status: 'resolved', source: 'sidecar-photo-taken', confidence: 'high', year: 2021 });
    expect(m.date.original).toBe(String(t(2021, 8, 22)));
  });

  it('preserves Unicode and emoji filenames', () => {
    const beach = mediaAt(result.media, 'Takeout/Google Photos/Photos from 2021/beach🌊.mp4');
    expect(beach.name).toBe('beach🌊.mp4');
    expect(beach.kind).toBe('video');
    expect(beach.metadataStatus).toBe('sidecar');
    const trip = mediaAt(result.media, 'Takeout 3/Google Photos/Holiday Album/family trip 🎉.mp4');
    expect(trip.date.year).toBe(2021);
  });

  it('handles every sidecar naming convention', () => {
    const method = (path: string) => mediaAt(result.media, path).matchMethod;
    expect(method('Takeout 2/Google Photos/Photos from 2021/IMG_LEGACY.jpeg')).toBe('exact');
    expect(method('Takeout 3/Google Photos/Photos from 2022/VID_20220306_141000(1).mp4')).toBe('duplicate-counter');
    expect(method('Takeout 2/Google Photos/Photos from 2022/VID_20220306_141000.mp4')).toBe('exact');
    expect(
      method('Takeout 2/Google Photos/Photos from 2022/Screenshot_2022-09-03-10-20-30-100_com.google.android.apps.photos.jpg'),
    ).toBe('exact');
    const old = 'Takeout Export/Takeout/Google Photos/Photos from 2020/';
    expect(method(`${old}IMG_1234.JPG`)).toBe('case-insensitive');
    expect(method(`${old}titled.jpg`)).toBe('title');
    expect(method(`${old}averyveryverylongfilenamethatgoogletruncated_abcdefghijk.jpg`)).toBe('truncated-name');
  });

  it('keeps the duplicate-counter sidecar on the (1) copy, not the original', () => {
    const original = mediaAt(result.media, 'Takeout 2/Google Photos/Photos from 2022/VID_20220306_141000.mp4');
    const copy = mediaAt(result.media, 'Takeout 3/Google Photos/Photos from 2022/VID_20220306_141000(1).mp4');
    expect(original.date.original).toBe(String(t(2022, 2, 5)));
    expect(copy.date.original).toBe(String(t(2022, 2, 6)));
  });

  it('uses companion metadata for motion photos, live photos and edited copies', () => {
    const dir = 'Photos from 2022';
    const motion = mediaAt(result.media, `Takeout 3/Google Photos/${dir}/PXL_20220704_181500123.MP`);
    expect(motion).toMatchObject({ kind: 'video', metadataStatus: 'companion', companionReason: 'motion-photo' });
    expect(motion.date).toMatchObject({ source: 'companion-photo-taken', confidence: 'medium', year: 2022 });

    const live = mediaAt(result.media, `Takeout 2/Google Photos/${dir}/IMG_0101.MOV`);
    expect(live).toMatchObject({ metadataStatus: 'companion', companionReason: 'live-photo' });

    const edited = mediaAt(result.media, `Takeout 3/Google Photos/${dir}/IMG_0101-edited.HEIC`);
    expect(edited).toMatchObject({ metadataStatus: 'companion', companionReason: 'edited-copy' });
    expect(edited.companionPath).toBe(`Takeout 2/Google Photos/${dir}/IMG_0101.HEIC`);
  });

  it('records unmatched JSON, album metadata and other Takeout JSON separately', () => {
    const status = (name: string) => result.json.find((j) => j.name === name);
    expect(status(`orphan.jpg${SUPP}`)).toMatchObject({ status: 'unmatched', kind: 'media-sidecar' });
    expect(status('metadata.json')).toMatchObject({ status: 'not-media-metadata', kind: 'album-metadata' });
    expect(status('shared_album_comments.json')).toMatchObject({ status: 'not-media-metadata', kind: 'other' });
  });

  it('reports invalid JSON but still links it to its media file', () => {
    const broken = mediaAt(result.media, 'Takeout 2/Google Photos/Photos from 2022/broken.jpg');
    expect(broken).toMatchObject({ metadataStatus: 'sidecar', sidecarInvalid: true });
    expect(broken.date.status).toBe('unknown');
    expect(result.issues).toEqual([
      expect.objectContaining({ kind: 'json-invalid', path: `Takeout 2/Google Photos/Photos from 2022/broken.jpg${SUPP}` }),
    ]);
  });

  it('falls back through the date priority and never uses folder names', () => {
    const dir = 'Takeout 2/Google Photos/Photos from 2022/';
    expect(mediaAt(result.media, `${dir}IMG-20220415-WA0007.jpeg`).date).toMatchObject({
      source: 'filename',
      confidence: 'medium',
      year: 2022,
      original: '20220415',
    });
    expect(mediaAt(result.media, `${dir}upload-only.png`).date).toMatchObject({
      source: 'sidecar-creation-time',
      confidence: 'low',
    });
    // In a "Photos from 2022" folder, but nothing else dates it: Unknown, not 2022.
    expect(mediaAt(result.media, `${dir}sticker.webp`).date).toMatchObject({ status: 'unknown', year: null });

    const mismatch = mediaAt(result.media, 'Takeout Export/Takeout/Google Photos/Photos from 2020/folder-mismatch.jpg');
    expect(mismatch.folderYear).toBe(2020);
    expect(mismatch.date.year).toBe(2019);
  });

  it('flags duplicate filenames without discarding either copy', () => {
    expect(result.duplicates).toEqual([
      {
        name: 'IMG_20210314_093000.jpg',
        files: [
          { path: 'Takeout 3/Google Photos/Holiday Album/IMG_20210314_093000.jpg', size: 2000 },
          { path: 'Takeout/Google Photos/Photos from 2021/IMG_20210314_093000.jpg', size: 2000 },
        ],
        sameSize: true,
      },
    ]);
    expect(result.media.filter((m) => m.name === 'IMG_20210314_093000.jpg')).toHaveLength(2);
  });

  it('builds the year breakdown from the scanned files', () => {
    expect(result.years).toEqual([
      { year: 2022, imageCount: 6, videoCount: 4, fileCount: 10, bytes: 3000 + 900 + 4000 + 800 + 600 + 300 + 200 + 3100 + 2200 + 950 },
      { year: 2021, imageCount: 4, videoCount: 2, fileCount: 6, bytes: 2000 + 5000 + 1500 + 700 + 2000 + 6000 },
      { year: 2020, imageCount: 3, videoCount: 0, fileCount: 3, bytes: 1200 },
      { year: 2019, imageCount: 1, videoCount: 0, fileCount: 1, bytes: 400 },
      { year: null, imageCount: 2, videoCount: 0, fileCount: 2, bytes: 150 },
    ]);
  });

  it('lists unsupported files and skips operating-system files', () => {
    expect(result.unsupported).toEqual([{ path: 'Takeout 3/archive_browser.html', name: 'archive_browser.html', extension: 'html' }]);
    expect(result.media.some((m) => m.name === '.DS_Store')).toBe(false);
  });

  it('reports progress through each phase', () => {
    expect(progress.map((p) => p.phase)).toEqual(expect.arrayContaining(['discovering', 'matching', 'finalising']));
    const last = progress[progress.length - 1];
    expect(last).toMatchObject({ phase: 'finalising', filesFound: 43, mediaFound: 22, jsonFound: 19 });
  });
});

describe('scanTakeoutFolder — failures', () => {
  it('records unreadable folders and files, and keeps scanning', async () => {
    const { root } = createFakeDirectory('Takeout', {
      'Google Photos': {
        'Photos from 2021': {
          'ok.jpg': mediaFile(10),
          'gone.jpg': failingFile('NotFoundError'),
          'locked.mp4': failingFile('NotReadableError'),
          'locked.jpg.supplemental-metadata.json': { kind: 'file', content: '{}', readError: 'NotReadableError' },
        },
        Private: failingDirectory('NotAllowedError', { 'hidden.jpg': mediaFile(10) }),
        'Photos from 2022': { 'later.jpg': mediaFile(10) },
      },
    });
    const result = await scanTakeoutFolder(root);
    expect(result.media.map((m) => m.name).sort()).toEqual(['later.jpg', 'ok.jpg']);
    expect(result.issues.map((i) => [i.kind, i.code, i.path])).toEqual([
      ['file-unreadable', 'not-found', 'Google Photos/Photos from 2021/gone.jpg'],
      ['json-unreadable', 'not-readable', 'Google Photos/Photos from 2021/locked.jpg.supplemental-metadata.json'],
      ['file-unreadable', 'not-readable', 'Google Photos/Photos from 2021/locked.mp4'],
      ['directory-unreadable', 'permission-denied', 'Google Photos/Private'],
    ]);
    expect(result.summary.unreadableCount).toBe(3);
    expect(result.summary.issueCount).toBe(4);
  });

  it('fails clearly when the selected folder itself cannot be read', async () => {
    const { root } = createFakeDirectory('Takeout', {}, { listError: 'NotAllowedError' });
    await expect(scanTakeoutFolder(root)).rejects.toMatchObject({ name: 'FileAccessError', code: 'permission-denied' });
  });

  it('fails clearly when the source folder has been deleted', async () => {
    const { root } = createFakeDirectory('Takeout', {}, { listError: 'NotFoundError' });
    await expect(scanTakeoutFolder(root)).rejects.toMatchObject({ code: 'not-found' });
  });

  it('stops when access is revoked part-way through', async () => {
    const files = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`IMG_${i}.jpg`, failingFile('NotAllowedError')]));
    const { root } = createFakeDirectory('Takeout', { 'Google Photos': { 'Photos from 2021': files } });
    const error: unknown = await scanTakeoutFolder(root).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(FileAccessError);
    expect(error).toMatchObject({ code: 'permission-denied' });
  });

  it('handles an empty folder', async () => {
    const { root } = createFakeDirectory('Empty', {});
    const result = await scanTakeoutFolder(root);
    expect(result.summary).toMatchObject({ mediaCount: 0, jsonCount: 0, yearCount: 0, directoryCount: 1 });
    expect(result.years).toEqual([]);
  });
});

describe('scanTakeoutFolder — cancellation', () => {
  it('stops promptly when cancelled', async () => {
    const files = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`IMG_${i}.jpg`, mediaFile(1)]));
    const tree: FakeTree = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`Album ${i}`, files]));
    const { root, stats } = createFakeDirectory('Takeout', { 'Google Photos': tree });
    const controller = new AbortController();
    const scan = scanTakeoutFolder(root, {
      signal: controller.signal,
      progressIntervalMs: 0,
      onProgress: (p) => {
        if (p.filesFound >= 300) controller.abort();
      },
    });
    await expect(scan).rejects.toMatchObject({ name: 'AbortError' });
    expect(stats.statCalls).toBeLessThan(10_000);
  });
});

describe('scanTakeoutFolder — large libraries', () => {
  it('walks tens of thousands of files without reading media contents', async () => {
    const FOLDERS = 60;
    const PER_FOLDER = 400; // 24,000 media + 24,000 sidecars
    const tree: Record<string, FakeTree> = {};
    for (let f = 0; f < FOLDERS; f += 1) {
      const year = 2000 + (f % 20);
      const folder: Record<string, ReturnType<typeof mediaFile>> = {};
      for (let i = 0; i < PER_FOLDER; i += 1) {
        const name = `IMG_${f}_${i}.jpg`;
        folder[name] = mediaFile(1_000_000);
        folder[`${name}${SUPP}`] = sidecarFile(name, t(year, 6));
      }
      tree[`Photos from ${year} (${f})`] = folder;
    }
    const { root, stats } = createFakeDirectory('Takeout', { 'Google Photos': tree });

    const started = performance.now();
    const result = await scanTakeoutFolder(root);
    const elapsed = performance.now() - started;

    expect(result.summary.mediaCount).toBe(FOLDERS * PER_FOLDER);
    expect(result.summary.jsonMatched).toBe(FOLDERS * PER_FOLDER);
    expect(result.summary.mediaBytes).toBe(FOLDERS * PER_FOLDER * 1_000_000);
    expect(result.summary.yearCount).toBe(20);
    expect(stats.mediaContentReads).toBe(0);
    expect(stats.listings).toBe(FOLDERS + 2);
    // Generous bound: a regression to quadratic matching would blow well past it.
    expect(elapsed).toBeLessThan(20_000);
  }, 60_000);
});
