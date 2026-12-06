import { describe, expect, it } from 'vitest';
import { createFakeDirectory, mediaFile, sidecarFile } from '@/services/scan/testing/fake-fs';
import { scanTakeoutFolder } from '@/services/scan/scanner';
import { joinScanResult, splitScanResult } from './scan-result-repository';

describe('scan result chunking', () => {
  it('round-trips a real scan result through chunks', async () => {
    const files = Object.fromEntries(
      Array.from({ length: 4500 }, (_, i) => [`IMG_${i}.jpg`, mediaFile(i + 1)] as const),
    );
    files['IMG_1.jpg.supplemental-metadata.json'] = sidecarFile('IMG_1.jpg', 1625900000);
    const { root } = createFakeDirectory('Takeout', { 'Google Photos': { 'Photos from 2021': files } });
    const result = await scanTakeoutFolder(root);

    const chunks = splitScanResult('s1', result);
    expect(chunks.every((c) => c.items.length <= 2000)).toBe(true);
    expect(chunks.filter((c) => c.section === 'media')).toHaveLength(3);
    expect(new Set(chunks.map((c) => c.part)).size).toBe(chunks.length);

    // Order of retrieval must not matter.
    expect(joinScanResult([...chunks].reverse())).toEqual(result);
  });

  it('returns null without a header chunk', () => {
    expect(joinScanResult([])).toBeNull();
  });
});
