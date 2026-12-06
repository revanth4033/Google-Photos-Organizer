import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { OrganiseItem, Session } from '@/types';

/**
 * IndexedDB holds structured local state only:
 * - `handles`: File System Access handles for the remembered source and
 *   destination folders (they can't go in localStorage).
 * - `sessions`: scan and organisation session records shown in Activity.
 * - `scan-results`: the inventory produced by a completed scan, split into
 *   chunks. It lists paths, sizes and dates — never media contents.
 * - `organise-items`: one record per file of an organisation run (planned
 *   destination name, status, error), so a run can resume after a closed tab.
 *
 * Opened from both the page and the organise worker; both use this module,
 * so the version always matches.
 */

export type StoredHandleKey = 'destination' | 'source';

/** One chunk of a stored scan result. */
export interface ScanResultChunk {
  readonly sessionId: string;
  readonly part: number;
  readonly section: string;
  readonly items: readonly unknown[];
}

interface OrganizerSchema extends DBSchema {
  handles: {
    key: StoredHandleKey;
    value: FileSystemDirectoryHandle;
  };
  sessions: {
    key: string;
    value: Session;
    indexes: { 'by-created': number };
  };
  'scan-results': {
    key: [string, number];
    value: ScanResultChunk;
    indexes: { 'by-session': string };
  };
  'organise-items': {
    key: [string, number];
    value: OrganiseItem;
    indexes: { 'by-session': string };
  };
}

const DB_NAME = 'google-photos-organizer';
const DB_VERSION = 3;

let dbPromise: Promise<IDBPDatabase<OrganizerSchema>> | null = null;

export function getDatabase(): Promise<IDBPDatabase<OrganizerSchema>> {
  dbPromise ??= openDB<OrganizerSchema>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion) {
      // Migrations are applied incrementally; never edit a released step.
      if (oldVersion < 1) {
        db.createObjectStore('handles');
        const sessions = db.createObjectStore('sessions', { keyPath: 'id' });
        sessions.createIndex('by-created', 'createdAt');
      }
      if (oldVersion < 2) {
        const results = db.createObjectStore('scan-results', { keyPath: ['sessionId', 'part'] });
        results.createIndex('by-session', 'sessionId');
      }
      // v3 (Phase 03) only adds a store: existing handles, sessions and scan results are untouched.
      if (oldVersion < 3) {
        const items = db.createObjectStore('organise-items', { keyPath: ['sessionId', 'index'] });
        items.createIndex('by-session', 'sessionId');
      }
    },
    blocking() {
      // Another tab is upgrading the schema; release our connection so it can proceed.
      void dbPromise?.then((db) => db.close());
      dbPromise = null;
    },
  }).catch((error: unknown) => {
    dbPromise = null; // allow a retry later
    throw error;
  });
  return dbPromise;
}
