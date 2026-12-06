import { describe, expect, it } from 'vitest';
import { parseEpochSeconds, parseTakeoutJson } from './sidecar-content';

const NOW = Date.UTC(2026, 11, 1);

/** Synthetic sidecar in the shape Google Takeout produces. */
const SIDECAR = JSON.stringify({
  title: 'IMG_20210710_084500.jpg',
  description: '',
  imageViews: '60',
  creationTime: { timestamp: '1631000000', formatted: '7 Sept 2021, 07:33:20 UTC' },
  photoTakenTime: { timestamp: '1625900000', formatted: '10 Jul 2021, 06:53:20 UTC' },
  geoData: { latitude: 0.0, longitude: 0.0, altitude: 0.0, latitudeSpan: 0.0, longitudeSpan: 0.0 },
  url: 'https://photos.google.com/photo/example',
  googlePhotosOrigin: { mobileUpload: { deviceFolder: { localFolderName: '' }, deviceType: 'ANDROID_PHONE' } },
});

describe('parseTakeoutJson', () => {
  it('extracts title, photoTakenTime and creationTime', () => {
    const parsed = parseTakeoutJson(SIDECAR, 'IMG_20210710_084500.jpg.supplemental-metadata.json', NOW);
    expect(parsed).toEqual({
      ok: true,
      kind: 'media-sidecar',
      data: {
        title: 'IMG_20210710_084500.jpg',
        photoTakenTime: { raw: '1625900000', timestampMs: 1625900000000, formatted: '10 Jul 2021, 06:53:20 UTC' },
        creationTime: { raw: '1631000000', timestampMs: 1631000000000, formatted: '7 Sept 2021, 07:33:20 UTC' },
      },
    });
  });

  it('accepts numeric timestamps and missing fields', () => {
    const parsed = parseTakeoutJson('{"title":"a.jpg","photoTakenTime":{"timestamp":1625900000}}', 'a.jpg.json', NOW);
    expect(parsed.ok && parsed.data.photoTakenTime?.timestampMs).toBe(1625900000000);
    expect(parsed.ok && parsed.data.creationTime).toBeNull();
  });

  it('keeps the raw value but no timestamp when it is zero or implausible', () => {
    const zero = parseTakeoutJson('{"photoTakenTime":{"timestamp":"0"}}', 'a.jpg.json', NOW);
    expect(zero.ok && zero.data.photoTakenTime).toEqual({ raw: '0', timestampMs: null, formatted: null });
    const future = parseTakeoutJson(`{"photoTakenTime":{"timestamp":"${NOW / 1000 + 10 * 86400}"}}`, 'a.jpg.json', NOW);
    expect(future.ok && future.data.photoTakenTime?.timestampMs).toBeNull();
  });

  it('classifies album metadata and other Takeout JSON', () => {
    expect(parseTakeoutJson('{"title":"Trip","description":"","access":"protected"}', 'metadata.json', NOW)).toMatchObject({
      kind: 'album-metadata',
    });
    expect(parseTakeoutJson('{"albumData":{"title":"Trip"}}', 'Trip.json', NOW)).toMatchObject({ kind: 'album-metadata' });
    expect(parseTakeoutJson('{"sharedAlbumComments":[]}', 'shared_album_comments.json', NOW)).toMatchObject({ kind: 'other' });
  });

  it('reports invalid JSON instead of throwing', () => {
    expect(parseTakeoutJson('{"title": ', 'a.jpg.json', NOW)).toMatchObject({ ok: false, kind: 'invalid' });
    expect(parseTakeoutJson('[1,2]', 'a.jpg.json', NOW)).toMatchObject({ ok: false, kind: 'invalid' });
    expect(parseTakeoutJson('', 'a.jpg.json', NOW)).toMatchObject({ ok: false, kind: 'invalid' });
  });
});

describe('parseEpochSeconds', () => {
  it('rejects non-numeric and pre-1900 values', () => {
    expect(parseEpochSeconds('abc', NOW)).toBeNull();
    expect(parseEpochSeconds('-5', NOW)).toBeNull();
    expect(parseEpochSeconds('1.5', NOW)).toBeNull();
    expect(parseEpochSeconds(' 1625900000 ', NOW)).toBe(1625900000000);
  });
});
