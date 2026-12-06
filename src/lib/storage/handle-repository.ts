import { getDatabase, type StoredHandleKey } from './database';

/** Persists a folder handle so it can be offered again after a reload. */
function createHandleRepository(key: StoredHandleKey) {
  return {
    async load(): Promise<FileSystemDirectoryHandle | null> {
      const db = await getDatabase();
      return (await db.get('handles', key)) ?? null;
    },

    /** Resolves only after the write transaction has committed. */
    async save(handle: FileSystemDirectoryHandle): Promise<void> {
      const db = await getDatabase();
      const tx = db.transaction('handles', 'readwrite');
      await Promise.all([tx.store.put(handle, key), tx.done]);
    },

    /** Resolves only after the deletion transaction has committed. */
    async clear(): Promise<void> {
      const db = await getDatabase();
      const tx = db.transaction('handles', 'readwrite');
      await Promise.all([tx.store.delete(key), tx.done]);
    },
  };
}

export const destinationHandleRepository = createHandleRepository('destination');

/** The extracted Takeout folder. Only a handle is stored, never folder contents. */
export const sourceHandleRepository = createHandleRepository('source');
