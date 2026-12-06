import { describe, expect, it } from 'vitest';
import { getTargetPathSegments, getYearFolder, UNKNOWN_DATE_FOLDER } from './layout';

describe('getYearFolder', () => {
  it('uses the resolved year as-is (no time-zone conversion)', () => {
    expect(getYearFolder(2021)).toBe('2021');
    expect(getYearFolder(2022)).toBe('2022');
  });
  it('falls back to Unknown Date', () => {
    expect(getYearFolder(null)).toBe(UNKNOWN_DATE_FOLDER);
    expect(getYearFolder(Number.NaN)).toBe(UNKNOWN_DATE_FOLDER);
    expect(getYearFolder(2021.5)).toBe(UNKNOWN_DATE_FOLDER);
  });
});

describe('getTargetPathSegments', () => {
  it('builds the documented layout', () => {
    expect(getTargetPathSegments(2024, 'video', 'clip.mp4')).toEqual(['Google Photos Backup', '2024', 'Videos', 'clip.mp4']);
    expect(getTargetPathSegments(null, 'image', 'a.jpg')).toEqual(['Google Photos Backup', 'Unknown Date', 'Images', 'a.jpg']);
  });
});
