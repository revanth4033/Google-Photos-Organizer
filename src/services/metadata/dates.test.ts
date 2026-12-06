import { describe, expect, it } from 'vitest';
import { findCompanions, type CompanionCandidate } from './companions';
import { collectDateCandidates, localYear, resolveCaptureDate } from './date-resolution';
import { parseFilenameDate } from './filename-date';
import type { TakeoutTimestamp } from './sidecar-content';

const NOW = new Date(2026, 11, 1).getTime();
const local = (...parts: [number, number, number, number?, number?, number?]) =>
  new Date(parts[0], parts[1] - 1, parts[2], parts[3] ?? 0, parts[4] ?? 0, parts[5] ?? 0).getTime();

describe('parseFilenameDate', () => {
  it.each([
    ['IMG_20210314_093000.jpg', local(2021, 3, 14, 9, 30, 0), 'second'],
    ['VID_20220306_141000(1).mp4', local(2022, 3, 6, 14, 10, 0), 'second'],
    ['PXL_20220704_181500123.MP', local(2022, 7, 4, 18, 15, 0), 'second'],
    ['20220512_083000(0).jpg', local(2022, 5, 12, 8, 30, 0), 'second'],
    ['Screenshot_2022-10-05-09-15-45-200_com.example.app.jpg', local(2022, 10, 5, 9, 15, 45), 'second'],
    ['Screenshot_20221108-193045_Messages.png', local(2022, 11, 8, 19, 30, 45), 'second'],
    ['Photo 2021-08-14 11.47.58.jpg', local(2021, 8, 14, 11, 47, 58), 'second'],
    ['IMG-20220415-WA0007.jpeg', local(2022, 4, 15), 'day'],
    ['signal-2023-03-04.jpg', local(2023, 3, 4), 'day'],
  ] as const)('%s', (name, timestamp, precision) => {
    expect(parseFilenameDate(name, NOW)).toMatchObject({ source: 'filename', timestamp, precision });
  });

  it.each([
    'beach🌊.mp4',
    'IMG_0101.HEIC',
    'download (2).jpeg',
    'IMG_20211340_101010.jpg', // month 13
    'IMG_20210230_101010.jpg', // 30 February
    'IMG_19850101_101010.jpg', // before 1990
    'IMG_20991231_101010.jpg', // future
    '1625900000123.jpg', // epoch-like digits
    'DSC_202108221.jpg', // date glued to more digits
  ])('finds no date in %s', (name) => {
    expect(parseFilenameDate(name, NOW)).toBeNull();
  });
});

const ts = (ms: number | null, raw = String((ms ?? 0) / 1000)): TakeoutTimestamp => ({ raw, timestampMs: ms, formatted: null });

describe('resolveCaptureDate', () => {
  const taken = Date.UTC(2021, 8, 26, 12);
  const created = Date.UTC(2023, 0, 10, 12);

  it('prefers photoTakenTime over every other source', () => {
    const resolution = resolveCaptureDate(
      collectDateCandidates(
        { fileName: 'IMG_20200101_101010.jpg', sidecarPhotoTaken: ts(taken), sidecarCreation: ts(created), companionPhotoTaken: null },
        NOW,
      ),
    );
    expect(resolution).toMatchObject({ status: 'resolved', source: 'sidecar-photo-taken', confidence: 'high', timestamp: taken, year: 2021 });
    expect(resolution.candidates.map((c) => c.source)).toEqual(['sidecar-photo-taken', 'filename', 'sidecar-creation-time']);
  });

  it('does not trust a filename date over metadata', () => {
    const resolution = resolveCaptureDate(
      collectDateCandidates({ fileName: 'IMG_20200101_101010.jpg', sidecarPhotoTaken: ts(taken), sidecarCreation: null, companionPhotoTaken: null }),
    );
    expect(resolution.year).toBe(2021);
  });

  it('uses companion, then filename, then upload time', () => {
    const companion = resolveCaptureDate(
      collectDateCandidates({ fileName: 'IMG_20200101_101010.MP', sidecarPhotoTaken: null, sidecarCreation: null, companionPhotoTaken: ts(taken) }),
    );
    expect(companion).toMatchObject({ source: 'companion-photo-taken', confidence: 'medium' });

    const filename = resolveCaptureDate(
      collectDateCandidates({ fileName: 'IMG_20200101_101010.jpg', sidecarPhotoTaken: null, sidecarCreation: ts(created), companionPhotoTaken: null }, NOW),
    );
    expect(filename).toMatchObject({ source: 'filename', confidence: 'medium', year: 2020, original: '20200101_101010' });

    const upload = resolveCaptureDate(
      collectDateCandidates({ fileName: 'holiday.jpg', sidecarPhotoTaken: ts(null, '0'), sidecarCreation: ts(created), companionPhotoTaken: null }),
    );
    expect(upload).toMatchObject({ source: 'sidecar-creation-time', confidence: 'low', year: 2023 });
  });

  it('reports Unknown when nothing reliable exists', () => {
    const unknown = resolveCaptureDate(
      collectDateCandidates({ fileName: 'beach🌊.mp4', sidecarPhotoTaken: null, sidecarCreation: null, companionPhotoTaken: null }),
    );
    expect(unknown).toEqual({
      status: 'unknown',
      source: null,
      confidence: null,
      timestamp: null,
      year: null,
      original: null,
      candidates: [],
    });
  });

  it('derives the year in local time, not UTC', () => {
    const timestamp = Date.UTC(2021, 5, 15, 12);
    expect(localYear(timestamp)).toBe(new Date(timestamp).getFullYear());
  });
});

describe('findCompanions', () => {
  const folder = 'Photos from 2022';
  const item = (id: number, name: string, kind: 'image' | 'video', hasSidecar: boolean): CompanionCandidate => ({
    id,
    folder,
    name,
    kind,
    hasSidecar,
  });

  it('links edited copies, motion photos and live photos to their original', () => {
    const companions = findCompanions([
      item(0, 'IMG_1.jpg', 'image', true),
      item(1, 'IMG_1-edited.jpg', 'image', false),
      item(2, 'PXL_1.MP.jpg', 'image', true),
      item(3, 'PXL_1.MP', 'video', false),
      item(4, 'IMG_2.HEIC', 'image', true),
      item(5, 'IMG_2.MOV', 'video', false),
      item(6, 'IMG_3-bearbeitet(1).jpg', 'image', false),
      item(7, 'IMG_3.jpg', 'image', true),
    ]);
    expect(companions.get(1)).toEqual({ companionId: 0, reason: 'edited-copy' });
    expect(companions.get(3)).toEqual({ companionId: 2, reason: 'motion-photo' });
    expect(companions.get(5)).toEqual({ companionId: 4, reason: 'live-photo' });
    expect(companions.get(6)).toEqual({ companionId: 7, reason: 'edited-copy' });
  });

  it('does not link unrelated files or files in other folders', () => {
    const companions = findCompanions([
      item(0, 'IMG_1.jpg', 'image', true),
      item(1, 'IMG_2.jpg', 'image', false),
      item(2, 'IMG_1.jpg', 'image', false), // an image is never a "live photo" of an image
      { ...item(3, 'IMG_1.MOV', 'video', false), folder: 'Other album' },
    ]);
    expect(companions.size).toBe(0);
  });
});
