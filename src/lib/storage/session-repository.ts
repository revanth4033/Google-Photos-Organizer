import type { Session } from '@/types';
import { getDatabase } from './database';

/** Session history (Activity). */
export const sessionRepository = {
  /** All sessions (scans and organisation runs), newest first. Records without a known `kind` are skipped. */
  async list(): Promise<Session[]> {
    const db = await getDatabase();
    const sessions = await db.getAllFromIndex('sessions', 'by-created');
    return sessions
      .filter((s) => {
        const kind = (s as Partial<Session>).kind;
        return kind === 'scan' || kind === 'organise';
      })
      .reverse();
  },

  async get(id: string): Promise<Session | null> {
    const db = await getDatabase();
    return (await db.get('sessions', id)) ?? null;
  },

  /** Insert or replace. Resolves after the transaction commits. */
  async put(session: Session): Promise<void> {
    const db = await getDatabase();
    const tx = db.transaction('sessions', 'readwrite');
    await Promise.all([tx.store.put(session), tx.done]);
  },
};
