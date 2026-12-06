import type { OrganiseItem } from '@/types';
import { getDatabase } from './database';

/** Items are written in batches of this size when a plan is first stored. */
const BATCH = 1000;

/** Per-file records of an organisation run. Used by the page (plan, details) and the organise worker (status updates). */
export const organiseItemRepository = {
  /** Store a whole plan. Each batch commits in its own transaction. */
  async saveAll(items: readonly OrganiseItem[]): Promise<void> {
    const db = await getDatabase();
    for (let start = 0; start < items.length; start += BATCH) {
      const tx = db.transaction('organise-items', 'readwrite');
      await Promise.all([...items.slice(start, start + BATCH).map((item) => tx.store.put(item)), tx.done]);
    }
  },

  /** Store one item. Resolves after the transaction commits. */
  async save(item: OrganiseItem): Promise<void> {
    const db = await getDatabase();
    const tx = db.transaction('organise-items', 'readwrite');
    await Promise.all([tx.store.put(item), tx.done]);
  },

  /** Every item of a run, in plan order. */
  async list(sessionId: string): Promise<OrganiseItem[]> {
    const db = await getDatabase();
    const items = await db.getAllFromIndex('organise-items', 'by-session', sessionId);
    return items.sort((a, b) => a.index - b.index);
  },
};
