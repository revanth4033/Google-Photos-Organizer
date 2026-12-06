import { describe, expect, it } from 'vitest';
import type { SelectedArchive } from '@/types';
import { checkArchive, hasZipSignature } from './archive-check';

const bytes = (...values: number[]) => new Uint8Array(values).buffer;

function archiveFromFile(file: File, overrides: Partial<SelectedArchive> = {}): SelectedArchive {
  return {
    id: '1',
    name: file.name,
    size: file.size,
    lastModified: file.lastModified,
    source: { kind: 'file', file },
    takeout: null,
    ...overrides,
  };
}

describe('hasZipSignature', () => {
  it('recognises a local file header', () => {
    expect(hasZipSignature(bytes(0x50, 0x4b, 0x03, 0x04))).toBe(true);
  });
  it('recognises an empty archive', () => {
    expect(hasZipSignature(bytes(0x50, 0x4b, 0x05, 0x06))).toBe(true);
  });
  it('rejects other data and short buffers', () => {
    expect(hasZipSignature(bytes(0x25, 0x50, 0x44, 0x46))).toBe(false);
    expect(hasZipSignature(bytes(0x50, 0x4b))).toBe(false);
  });
});

describe('checkArchive', () => {
  it('accepts a file that starts with a ZIP signature', async () => {
    const file = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0])], 'a.zip', { lastModified: 5 });
    expect(await checkArchive(archiveFromFile(file))).toBe('ok');
  });

  it('flags a file that is not a ZIP', async () => {
    const file = new File(['hello world'], 'a.zip', { lastModified: 5 });
    expect(await checkArchive(archiveFromFile(file))).toBe('not-zip');
  });

  it('flags a file that changed since selection', async () => {
    const file = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], 'a.zip', { lastModified: 5 });
    expect(await checkArchive(archiveFromFile(file, { size: 999 }))).toBe('changed');
  });
});
