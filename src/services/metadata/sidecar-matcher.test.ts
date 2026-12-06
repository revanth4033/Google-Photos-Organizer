import { describe, expect, it } from 'vitest';
import { matchSidecars, type MatchableMedia, type MatchableSidecar } from './sidecar-matcher';
import { parseSidecarName } from './sidecar-names';

const FOLDER = 'Photos from 2022';

function media(...names: string[]): MatchableMedia[] {
  return names.map((name, id) => ({ id, folder: FOLDER, name }));
}

function sidecars(...entries: (string | [name: string, title: string | null, folder?: string])[]): MatchableSidecar[] {
  return entries.map((entry, id) => {
    const [name, title, folder] = typeof entry === 'string' ? [entry, null, FOLDER] : entry;
    const nameInfo = parseSidecarName(name);
    if (!nameInfo) throw new Error(name);
    return { id, folder: folder ?? FOLDER, nameInfo, title };
  });
}

describe('matchSidecars', () => {
  it('matches exact names', () => {
    const result = matchSidecars(media('a.jpg', 'b.mp4'), sidecars('b.mp4.supplemental-metadata.json', 'a.jpg.json'));
    expect(result.byMedia.get(0)).toBe(1);
    expect(result.byMedia.get(1)).toBe(0);
    expect(result.bySidecar.get(0)?.method).toBe('exact');
  });

  it('only matches within the same library folder', () => {
    const result = matchSidecars(media('a.jpg'), sidecars(['a.jpg.json', null, 'Photos from 2021']));
    expect(result.byMedia.size).toBe(0);
  });

  it('assigns duplicate counters to the right copy even when listed in either order', () => {
    const m = media('VID.mp4', 'VID(1).mp4');
    const s = sidecars('VID.mp4.supplemental-metadata(1).json', 'VID.mp4.supplemental-metadata.json');
    const result = matchSidecars(m, s);
    expect(result.byMedia.get(1)).toBe(0); // VID(1).mp4 ← …(1).json
    expect(result.byMedia.get(0)).toBe(1); // VID.mp4 ← plain sidecar
    expect(result.bySidecar.get(0)?.method).toBe('duplicate-counter');
  });

  it('falls back to the base name when the (n) copy does not exist', () => {
    const result = matchSidecars(media('IMG.jpg'), sidecars('IMG.jpg.supplemental-metadata(1).json'));
    expect(result.byMedia.get(0)).toBe(0);
    expect(result.bySidecar.get(0)?.method).toBe('exact');
  });

  it('does not let a fallback steal a file another sidecar matches exactly', () => {
    const result = matchSidecars(media('IMG.jpg'), sidecars('IMG.jpg.json(1).json', 'IMG.jpg.json'));
    expect(result.byMedia.get(0)).toBe(1);
  });

  it('matches regardless of case and Unicode normalisation', () => {
    const result = matchSidecars(
      media('IMG_1234.JPG', 'café.jpg'),
      sidecars('img_1234.jpg.supplemental-metadata.json', 'café.jpg.supplemental-metadata.json'),
    );
    expect(result.bySidecar.get(0)?.method).toBe('case-insensitive');
    expect(result.bySidecar.get(1)?.method).toBe('exact');
  });

  it('uses the JSON title when the filename does not help', () => {
    const result = matchSidecars(media('holiday.jpg'), sidecars(['weird.json', 'holiday.jpg']));
    expect(result.bySidecar.get(0)?.method).toBe('title');
  });

  it('matches a truncated name only when exactly one file fits', () => {
    const unique = matchSidecars(
      media('a_very_long_camera_filename_0001.jpg', 'other.jpg'),
      sidecars('a_very_long_camera_filenam.json'),
    );
    expect(unique.bySidecar.get(0)?.method).toBe('truncated-name');

    const ambiguous = matchSidecars(
      media('a_very_long_camera_filename_0001.jpg', 'a_very_long_camera_filename_0002.jpg'),
      sidecars('a_very_long_camera_filenam.json'),
    );
    expect(ambiguous.byMedia.size).toBe(0);
  });

  it('never prefix-matches short names', () => {
    const result = matchSidecars(media('IMG_1.jpg'), sidecars('IMG.json'));
    expect(result.byMedia.size).toBe(0);
  });

  it('leaves unmatched sidecars and media unmatched', () => {
    const result = matchSidecars(media('a.jpg'), sidecars('b.jpg.json'));
    expect(result.byMedia.size).toBe(0);
    expect(result.bySidecar.size).toBe(0);
  });

  it('attaches one sidecar to every copy of the same library path', () => {
    const copies: MatchableMedia[] = [
      { id: 0, folder: FOLDER, name: 'a.jpg' },
      { id: 1, folder: FOLDER, name: 'a.jpg' },
    ];
    const result = matchSidecars(copies, sidecars('a.jpg.json'));
    expect(result.bySidecar.get(0)?.mediaIds).toEqual([0, 1]);
  });
});
