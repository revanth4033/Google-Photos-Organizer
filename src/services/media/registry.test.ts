import { describe, expect, it } from 'vitest';
import {
  classifyFileName,
  getExtension,
  getMediaKind,
  isIgnoredDirectoryName,
  isIgnoredFileName,
  MEDIA_FORMATS,
} from './registry';

describe('media registry', () => {
  it.each([
    ['IMG_20210314_093000.jpg', 'image'],
    ['IMG-20220415-WA0007.jpeg', 'image'],
    ['Screenshot_20221108-193045_Messages.png', 'image'],
    ['sticker.webp', 'image'],
    ['IMG_0101.HEIC', 'image'],
    ['photo.heif', 'image'],
    ['scan.TIFF', 'image'],
    ['scan.tif', 'image'],
    ['old.bmp', 'image'],
    ['anim.gif', 'image'],
    ['DSC_0001.NEF', 'image'],
    ['IMG_1234.CR2', 'image'],
    ['PXL_1.dng', 'image'],
    ['VID_20220306_141000.mp4', 'video'],
    ['IMG_0102.MOV', 'video'],
    ['clip.m4v', 'video'],
    ['old.avi', 'video'],
    ['movie.mkv', 'video'],
    ['phone.3gp', 'video'],
    ['screen.webm', 'video'],
    ['PXL_20220704_181500123.MP', 'video'],
  ])('classifies %s as %s', (name, kind) => {
    expect(classifyFileName(name).category).toBe(kind);
    expect(getMediaKind(name)).toBe(kind);
  });

  it('accepts any filename, including Unicode and emoji, as long as the extension is known', () => {
    expect(classifyFileName('beach🌊.mp4').category).toBe('video');
    expect(classifyFileName('family trip 🎉.mp4').category).toBe('video');
    expect(classifyFileName('Ünïcödé fötö.JPG').category).toBe('image');
    expect(classifyFileName('download (2).jpeg').category).toBe('image');
    expect(classifyFileName('20220512_083000(0).jpg').category).toBe('image');
  });

  it('never treats JSON metadata as media, whatever it is named', () => {
    expect(classifyFileName('IMG_1.jpg.supplemental-metadata.json').category).toBe('json');
    expect(classifyFileName('IMG_1.jpg.json').category).toBe('json');
    expect(classifyFileName('metadata.JSON').category).toBe('json');
    expect(getMediaKind('IMG_1.jpg.json')).toBeNull();
  });

  it('ignores operating-system files', () => {
    for (const name of ['.DS_Store', '._IMG_1.jpg', 'Thumbs.db', 'desktop.ini', 'Icon\r']) {
      expect(isIgnoredFileName(name)).toBe(true);
      expect(classifyFileName(name).category).toBe('ignored');
    }
    expect(isIgnoredDirectoryName('__MACOSX')).toBe(true);
    expect(isIgnoredDirectoryName('Photos from 2021')).toBe(false);
  });

  it('reports other files as unsupported', () => {
    expect(classifyFileName('archive_browser.html').category).toBe('unsupported');
    expect(classifyFileName('notes.txt').category).toBe('unsupported');
    expect(classifyFileName('README').category).toBe('unsupported');
  });

  it('extracts lower-case extensions and handles edge cases', () => {
    expect(getExtension('a.B.JPG')).toBe('jpg');
    expect(getExtension('.DS_Store')).toBe('');
    expect(getExtension('noext')).toBe('');
    expect(getExtension('trailing.')).toBe('');
  });

  it('has no duplicate extensions in the registry', () => {
    const extensions = MEDIA_FORMATS.map((f) => f.extension);
    expect(new Set(extensions).size).toBe(extensions.length);
    expect(extensions.every((e) => e === e.toLowerCase() && !e.startsWith('.'))).toBe(true);
  });
});
