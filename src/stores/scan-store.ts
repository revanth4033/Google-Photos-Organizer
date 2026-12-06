import { create } from 'zustand';
import type { ScanProgress, ScanResult, ScanSession } from '@/types';

export type ScanRunStatus = 'idle' | 'running' | 'cancelling';

export interface ScanFailure {
  readonly code: 'permission-denied' | 'not-found' | 'unknown';
  readonly message: string;
}

/**
 * The scan currently running in this tab, and the result being viewed.
 * Persistent history lives in IndexedDB (session-store / lib/storage).
 */
interface ScanState {
  readonly status: ScanRunStatus;
  readonly sessionId: string | null;
  readonly startedAt: number | null;
  readonly progress: ScanProgress | null;
  /** The result shown on the results step, either just produced or reopened from history. */
  readonly result: ScanResult | null;
  readonly resultSession: ScanSession | null;
  /** Why the last scan stopped, shown on the selection step. */
  readonly failure: ScanFailure | null;
}

interface ScanActions {
  begin: (sessionId: string, startedAt: number) => void;
  setProgress: (progress: ScanProgress) => void;
  setCancelling: () => void;
  finish: (outcome: { result?: ScanResult; session?: ScanSession; failure?: ScanFailure }) => void;
  showResult: (session: ScanSession, result: ScanResult) => void;
  clearFailure: () => void;
}

export const useScanStore = create<ScanState & ScanActions>()((set) => ({
  status: 'idle',
  sessionId: null,
  startedAt: null,
  progress: null,
  result: null,
  resultSession: null,
  failure: null,

  begin: (sessionId, startedAt) =>
    set({ status: 'running', sessionId, startedAt, progress: null, failure: null, result: null, resultSession: null }),
  setProgress: (progress) => set({ progress }),
  setCancelling: () => set((s) => (s.status === 'running' ? { status: 'cancelling' } : s)),
  finish: ({ result, session, failure }) =>
    set({
      status: 'idle',
      sessionId: null,
      startedAt: null,
      progress: null,
      result: result ?? null,
      resultSession: session ?? null,
      failure: failure ?? null,
    }),
  showResult: (session, result) => set({ result, resultSession: session, failure: null }),
  clearFailure: () => set({ failure: null }),
}));
