import { describe, expect, it } from 'vitest';
import { findDuplicateNames } from './duplicates';
import { folderYearHint, locateInLibrary } from './library-path';

const split = (path: string) => path.split('/');

describe('locateInLibrary', () => {
  it.each([
    ['Takeout/Google Photos/Photos from 2021/IMG_1.jpg', 'Photos from 2021/IMG_1.jpg'],
    ['Takeout 2/Google Photos/Photos from 2021/IMG_1.jpg.json', 'Photos from 2021/IMG_1.jpg.json'],
    ['Takeout Export/Takeout/Google Photos/Photos from 2022/a.jpg', 'Photos from 2022/a.jpg'],
    ['takeout-20240315T081237Z-001/Takeout/Google Fotos/Fotos von 2021/a.jpg', 'Fotos von 2021/a.jpg'],
    ['Takeout 3/Google Photos/Holiday Album/a.jpg', 'Holiday Album/a.jpg'],
    // No "Google Photos" folder: fall back to the last Takeout folder.
    ['Takeout 4/Photos from 2020/a.jpg', 'Photos from 2020/a.jpg'],
    // Neither: the path as selected.
    ['Photos from 2020/a.jpg', 'Photos from 2020/a.jpg'],
    ['a.jpg', 'a.jpg'],
  ])('%s → %s', (path, libraryPath) => {
    expect(locateInLibrary(split(path)).libraryPath).toBe(libraryPath);
  });

  it('gives the same library folder for files from different archives', () => {
    const a = locateInLibrary(split('Takeout/Google Photos/Photos from 2021/IMG_1.jpg'));
    const b = locateInLibrary(split('Takeout 3/Google Photos/Photos from 2021/IMG_1.jpg.supplemental-metadata.json'));
    expect(a.libraryFolder).toBe(b.libraryFolder);
  });

  it('does not treat a file named "Google Photos" as the library root', () => {
    expect(locateInLibrary(split('Takeout/Google Photos')).libraryPath).toBe('Google Photos');
  });
});

describe('folderYearHint', () => {
  it('reads years from Takeout year folders only', () => {
    expect(folderYearHint('Photos from 2021')).toBe(2021);
    expect(folderYearHint('Fotos von 2019')).toBe(2019);
    expect(folderYearHint('Holiday Album')).toBeNull();
    expect(folderYearHint('Holiday 2020')).toBeNull();
    expect(folderYearHint('')).toBeNull();
  });
});

describe('findDuplicateNames', () => {
  it('groups names case-insensitively and notes when sizes differ', () => {
    const groups = findDuplicateNames([
      { name: 'IMG_0001.jpg', path: 'A/IMG_0001.jpg', size: 100 },
      { name: 'img_0001.JPG', path: 'B/img_0001.JPG', size: 200 },
      { name: 'IMG_0002.jpg', path: 'A/IMG_0002.jpg', size: 100 },
      { name: 'IMG_0002(1).jpg', path: 'A/IMG_0002(1).jpg', size: 100 },
    ]);
    expect(groups).toEqual([
      {
        name: 'IMG_0001.jpg',
        files: [
          { path: 'A/IMG_0001.jpg', size: 100 },
          { path: 'B/img_0001.JPG', size: 200 },
        ],
        sameSize: false,
      },
    ]);
  });
});
