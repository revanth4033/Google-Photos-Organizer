import { create } from 'zustand';
import { sessionRepository } from '@/lib/storage';
import type { OrganiseSession, ScanSession, Session } from '@/types';

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

interface SessionState {
  readonly sessions: readonly Session[];
  readonly status: LoadStatus;
  readonly error: string | null;
}

interface SessionActions {
  load: () => Promise<void>;
  /** Reflect a session that was just written to IndexedDB, without reloading everything. */
  upsert: (session: Session) => void;
}

/** Session history, loaded from IndexedDB. Newest first. */
export const useSessionStore = create<SessionState & SessionActions>()((set, get) => ({
  sessions: [],
  status: 'idle',
  error: null,

  load: async () => {
    if (get().status === 'loading') return;
    set({ status: 'loading', error: null });
    try {
      const sessions = await sessionRepository.list();
      set({ sessions, status: 'ready' });
    } catch (error) {
      console.error('Failed to load sessions', error);
      set({ status: 'error', error: 'History could not be loaded from browser storage.' });
    }
  },

  upsert: (session) =>
    set((state) => {
      const others = state.sessions.filter((s) => s.id !== session.id);
      return { sessions: [session, ...others].sort((a, b) => b.createdAt - a.createdAt) };
    }),
}));

export function selectLatestSession(state: SessionState): Session | null {
  return state.sessions[0] ?? null;
}

const isScan = (s: Session): s is ScanSession => s.kind === 'scan';
const isOrganise = (s: Session): s is OrganiseSession => s.kind === 'organise';

export function selectLatestScan(state: SessionState): ScanSession | null {
  return state.sessions.find(isScan) ?? null;
}

/** The most recent scan that finished successfully. */
export function selectLatestCompletedScan(state: SessionState): ScanSession | null {
  return state.sessions.filter(isScan).find((s) => s.status === 'completed') ?? null;
}

/** The most recent organisation run, of any outcome. */
export function selectLatestOrganise(state: SessionState): OrganiseSession | null {
  return state.sessions.find(isOrganise) ?? null;
}
