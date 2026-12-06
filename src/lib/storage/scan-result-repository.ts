import type { ScanResult } from '@/types';
import { getDatabase, type ScanResultChunk } from './database';

/**
 * Stores a scan's full inventory so results survive a reload and Phase 03
 * can organise from it without rescanning. Large arrays are split into
 * chunks to keep each IndexedDB record a manageable size.
 */

const CHUNK_SIZE = 2000;

type ArraySection = 'media' | 'json' | 'unsupported' | 'issues' | 'duplicates';
const ARRAY_SECTIONS: readonly ArraySection[] = ['media', 'json', 'unsupported', 'issues', 'duplicates'];

type ScanResultHeader = Omit<ScanResult, ArraySection>;

export function splitScanResult(sessionId: string, result: ScanResult): ScanResultChunk[] {
  const { media, json, unsupported, issues, duplicates, ...header } = result;
  const arrays: Record<ArraySection, readonly unknown[]> = { media, json, unsupported, issues, duplicates };
  const chunks: ScanResultChunk[] = [{ sessionId, part: 0, section: 'header', items: [header] }];
  for (const section of ARRAY_SECTIONS) {
    const items = arrays[section];
    for (let start = 0; start < items.length; start += CHUNK_SIZE) {
      chunks.push({ sessionId, part: chunks.length, section, items: items.slice(start, start + CHUNK_SIZE) });
    }
  }
  return chunks;
}

export function joinScanResult(chunks: readonly ScanResultChunk[]): ScanResult | null {
  const sorted = [...chunks].sort((a, b) => a.part - b.part);
  const header = sorted.find((c) => c.section === 'header')?.items[0] as ScanResultHeader | undefined;
  if (!header) return null;
  const collect = <T>(section: ArraySection) =>
    sorted.filter((c) => c.section === section).flatMap((c) => c.items) as T[];
  return {
    ...header,
    media: collect('media'),
    json: collect('json'),
    unsupported: collect('unsupported'),
    issues: collect('issues'),
    duplicates: collect('duplicates'),
  };
}

export const scanResultRepository = {
  /** Writes every chunk in one transaction, so a result is either fully stored or not at all. */
  async save(sessionId: string, result: ScanResult): Promise<void> {
    const db = await getDatabase();
    const tx = db.transaction('scan-results', 'readwrite');
    const index = tx.store.index('by-session');
    const writes: Promise<unknown>[] = [];
    for await (const cursor of index.iterate(sessionId)) writes.push(cursor.delete());
    for (const chunk of splitScanResult(sessionId, result)) writes.push(tx.store.put(chunk));
    await Promise.all([...writes, tx.done]);
  },

  async load(sessionId: string): Promise<ScanResult | null> {
    const db = await getDatabase();
    return joinScanResult(await db.getAllFromIndex('scan-results', 'by-session', sessionId));
  },

  async delete(sessionId: string): Promise<void> {
    const db = await getDatabase();
    const tx = db.transaction('scan-results', 'readwrite');
    const writes: Promise<unknown>[] = [];
    for await (const cursor of tx.store.index('by-session').iterate(sessionId)) writes.push(cursor.delete());
    await Promise.all([...writes, tx.done]);
  },
};
