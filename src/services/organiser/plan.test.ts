import { describe, expect, it } from 'vitest';
import type { ScannedMedia } from '@/types';
import { firstFreeName, nameKey, withCounter } from './naming';
import { folderKey, planOrganisation, plannedFolders, type ExistingNames } from './plan';
import { countItems, summariseItemYears } from './summary';
import { scanned } from './testing/fake-copy-fs';

const NONE: ExistingNames = new Map();
const IMAGES_2022 = folderKey(['Google Photos Backup', '2022', 'Images']);

describe('naming', () => {
  it('adds a counter before the extension, preserving the name', () => {
    expect(withCounter('IMG_1234.jpg', 1)).toBe('IMG_1234 (1).jpg');
    expect(withCounter('beach🌊.mp4', 2)).toBe('beach🌊 (2).mp4');
    expect(withCounter('PXL_1.MP.jpg', 1)).toBe('PXL_1.MP (1).jpg');
    expect(withCounter('README', 3)).toBe('README (3)');
  });

  it('keeps the original name when free and otherwise takes the lowest free counter', () => {
    const taken = new Set(['a.jpg', 'a (1).jpg'].map(nameKey));
    expect(firstFreeName('b.jpg', (n) => taken.has(nameKey(n)))).toBe('b.jpg');
    expect(firstFreeName('a.jpg', (n) => taken.has(nameKey(n)))).toBe('a (2).jpg');
  });

  it('compares names like macOS does (case- and normalisation-insensitive)', () => {
    expect(nameKey('IMG_1.JPG')).toBe(nameKey('img_1.jpg'));
    expect(nameKey('café.jpg')).toBe(nameKey('café.jpg'));
  });
});

describe('planOrganisation', () => {
  it('places files by resolved year and kind, with no Takeout nesting', () => {
    const items = planOrganisation('s', [
      scanned('Takeout/Google Photos/Photos from 2021/IMG_1.jpg', 'image', 10, 2021),
      scanned('Takeout 2/Google Photos/Photos from 2021/beach🌊.mp4', 'video', 20, 2021),
      scanned('Takeout 3/Google Photos/Trip/clip.MOV', 'video', 30, 2022),
      scanned('Takeout/Google Photos/Photos from 2022/sticker.webp', 'image', 5, null),
    ], NONE);
    expect(items.map((i) => [...i.targetFolder, i.targetName].join('/'))).toEqual([
      'Google Photos Backup/2021/Images/IMG_1.jpg',
      'Google Photos Backup/2021/Videos/beach🌊.mp4',
      'Google Photos Backup/2022/Videos/clip.MOV',
      'Google Photos Backup/Unknown Date/Images/sticker.webp',
    ]);
    expect(items.every((i) => i.status === 'pending' && !i.renamed)).toBe(true);
  });

  it('uses the scan’s resolved local year, never Google’s folder or the UTC year', () => {
    // Taken 00:15 on 1 Jan 2022 in a time zone 5½ hours ahead of UTC = 18:45 UTC on 31 Dec 2021,
    // so Google filed it under "Photos from 2021". The scan resolved the local year: 2022.
    const media: ScannedMedia = {
      ...scanned('Takeout/Google Photos/Photos from 2021/IMG_20220101_001500.jpg', 'image', 10, 2022),
      folderYear: 2021,
    };
    const [item] = planOrganisation('s', [{ ...media, date: { ...media.date, timestamp: Date.UTC(2021, 11, 31, 18, 45) } }], NONE);
    expect(item?.targetFolder).toEqual(['Google Photos Backup', '2022', 'Images']);
    expect(item?.year).toBe(2022);
  });

  it('only plans folders that will contain files', () => {
    const folders = plannedFolders([scanned('a.jpg', 'image', 1, 2020), scanned('b.jpg', 'image', 1, 2021)]);
    expect(folders.map((f) => f.join('/'))).toEqual(['Google Photos Backup/2020/Images', 'Google Photos Backup/2021/Images']);
  });

  it('keeps both files when two sources share a name, deterministically', () => {
    const media = [
      scanned('Takeout 3/Google Photos/Trip/IMG_1.jpg', 'image', 10, 2022),
      scanned('Takeout/Google Photos/Photos from 2022/IMG_1.jpg', 'image', 10, 2022),
      scanned('Takeout/Google Photos/Photos from 2022/img_1.JPG', 'image', 11, 2022),
    ];
    const first = planOrganisation('s', media, NONE);
    const second = planOrganisation('s', [...media].reverse(), NONE);
    const names = (items: typeof first) => items.map((i) => `${i.sourcePath} → ${i.targetName}`);
    expect(names(first)).toEqual(names(second));
    expect(first.map((i) => i.targetName)).toEqual(['IMG_1.jpg', 'IMG_1 (1).jpg', 'img_1 (2).JPG']);
    expect(first.filter((i) => i.renamed)).toHaveLength(2);
  });

  it('never plans over a name that already exists in the destination', () => {
    const existing: ExistingNames = new Map([[IMAGES_2022, new Set(['img_1.jpg', 'img_1 (1).jpg'].map(nameKey))]]);
    const [item] = planOrganisation('s', [scanned('x/IMG_1.jpg', 'image', 10, 2022)], existing);
    expect(item).toMatchObject({ targetName: 'IMG_1 (2).jpg', renamed: true, existedInDestination: true });
  });

  it('summarises planned and copied files per year', () => {
    const items = planOrganisation('s', [
      scanned('a.jpg', 'image', 100, 2021),
      scanned('b.mp4', 'video', 200, 2021),
      scanned('c.jpg', 'image', 300, null),
    ], NONE);
    expect(summariseItemYears(items)).toEqual([
      { year: 2021, imageCount: 1, videoCount: 1, fileCount: 2, bytes: 300 },
      { year: null, imageCount: 1, videoCount: 0, fileCount: 1, bytes: 300 },
    ]);
    expect(summariseItemYears(items, true)).toEqual([]);
    expect(countItems(items)).toMatchObject({ totalFiles: 3, totalBytes: 600, copiedFiles: 0, pendingFiles: 3 });
  });
});
