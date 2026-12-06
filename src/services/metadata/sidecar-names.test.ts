import { describe, expect, it } from 'vitest';
import { insertDuplicateCounter, parseSidecarName } from './sidecar-names';

describe('parseSidecarName', () => {
  it.each([
    // [json name, base, duplicate index, marker, candidates]
    ['IMG_20210710_084500.jpg.supplemental-metadata.json', 'IMG_20210710_084500.jpg', null, 'supplemental', ['IMG_20210710_084500.jpg']],
    ['IMG_1.jpg.json', 'IMG_1.jpg', null, 'none', ['IMG_1.jpg']],
    ['IMG_1.jpg.supplemental-metad.json', 'IMG_1.jpg', null, 'supplemental-truncated', ['IMG_1.jpg']],
    ['IMG_1.jpg.suppl.json', 'IMG_1.jpg', null, 'supplemental-truncated', ['IMG_1.jpg']],
    ['IMG_1.jpg.s.json', 'IMG_1.jpg', null, 'supplemental-truncated', ['IMG_1.jpg']],
    ['PXL_20220402_150000250.PORTRAIT.jpg.supplemental-metadata.json', 'PXL_20220402_150000250.PORTRAIT.jpg', null, 'supplemental', ['PXL_20220402_150000250.PORTRAIT.jpg']],
    ['PXL_20220704_181500123.MP.jpg.supplemental-metadata.json', 'PXL_20220704_181500123.MP.jpg', null, 'supplemental', ['PXL_20220704_181500123.MP.jpg']],
    ['VID_20220306_141000.mp4.supplemental-metadata(1).json', 'VID_20220306_141000.mp4', 1, 'supplemental', ['VID_20220306_141000(1).mp4', 'VID_20220306_141000.mp4']],
    ['IMG_1234.jpg(2).json', 'IMG_1234.jpg', 2, 'none', ['IMG_1234(2).jpg', 'IMG_1234.jpg']],
    ['20220512_083000(0).jpg.supplemental-metadata.json', '20220512_083000(0).jpg', null, 'supplemental', ['20220512_083000(0).jpg']],
    ['download (2).jpeg.supplemental-metadata.json', 'download (2).jpeg', null, 'supplemental', ['download (2).jpeg']],
    ['beach🌊.mp4.supplemental-metadata.json', 'beach🌊.mp4', null, 'supplemental', ['beach🌊.mp4']],
    ['IMG_1.JPG.SUPPLEMENTAL-METADATA.JSON', 'IMG_1.JPG', null, 'supplemental', ['IMG_1.JPG']],
  ] as const)('%s', (name, base, duplicateIndex, marker, candidates) => {
    expect(parseSidecarName(name)).toMatchObject({ base, duplicateIndex, marker, candidates });
  });

  it('does not assume that removing .json gives the media name', () => {
    const info = parseSidecarName('IMG_1.jpg.supplemental-metadata.json');
    expect(info?.base).not.toBe('IMG_1.jpg.supplemental-metadata');
  });

  it('flags names that describe a media file', () => {
    expect(parseSidecarName('IMG_1.jpg.json')?.looksLikeMediaSidecar).toBe(true);
    expect(parseSidecarName('anything.supplemental-metadata.json')?.looksLikeMediaSidecar).toBe(true);
    expect(parseSidecarName('metadata.json')?.looksLikeMediaSidecar).toBe(false);
    expect(parseSidecarName('shared_album_comments.json')?.looksLikeMediaSidecar).toBe(false);
    expect(parseSidecarName('print-subscriptions.json')?.looksLikeMediaSidecar).toBe(false);
  });

  it('normalises Unicode to NFC', () => {
    const decomposed = 'café.jpg.supplemental-metadata.json';
    expect(parseSidecarName(decomposed)?.base).toBe('café.jpg');
  });

  it('returns null for non-JSON files', () => {
    expect(parseSidecarName('IMG_1.jpg')).toBeNull();
  });
});

describe('insertDuplicateCounter', () => {
  it('inserts before the last extension', () => {
    expect(insertDuplicateCounter('a.jpg', 1)).toBe('a(1).jpg');
    expect(insertDuplicateCounter('PXL_1.MP.jpg', 2)).toBe('PXL_1.MP(2).jpg');
    expect(insertDuplicateCounter('noext', 1)).toBe('noext(1)');
  });
});
