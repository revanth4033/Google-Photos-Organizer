import { create } from 'zustand';
import type { OrganiseItem, OrganiseProgress, OrganiseSession, OrganiseYearSummary } from '@/types';

export type OrganiseRunStatus = 'idle' | 'starting' | 'running' | 'cancelling';

/** What the Organise screen shows before anything is copied. Counted from the scan inventory and the destination. */
export interface OrganisePreview {
  readonly scanSessionId: string;
  readonly sourceName: string;
  readonly destinationName: string;
  readonly totalFiles: number;
  readonly totalBytes: number;
  readonly imageCount: number;
  readonly videoCount: number;
  readonly years: readonly OrganiseYearSummary[];
  /** Folder names that will be created or used, e.g. ['2020', '2021', 'Unknown Date']. */
  readonly yearFolders: readonly string[];
  readonly destination:
    | { readonly status: 'checked'; readonly hasBackupFolder: boolean; readonly existingFiles: number; readonly nameConflicts: number }
    /** The destination couldn't be listed yet (needs permission). */
    | { readonly status: 'unknown'; readonly reason: string };
}

/** A finished (or stopped) run being viewed on the completion screen. */
export interface OrganiseView {
  readonly session: OrganiseSession;
  readonly items: readonly OrganiseItem[];
}

interface OrganiseState {
  readonly status: OrganiseRunStatus;
  readonly sessionId: string | null;
  readonly progress: OrganiseProgress | null;
  readonly preview: OrganisePreview | null;
  readonly previewLoading: boolean;
  readonly view: OrganiseView | null;
}

interface OrganiseActions {
  setPreview: (preview: OrganisePreview | null, loading?: boolean) => void;
  begin: (sessionId: string) => void;
  setProgress: (progress: OrganiseProgress) => void;
  setCancelling: () => void;
  finish: (view: OrganiseView | null) => void;
  showView: (view: OrganiseView) => void;
}

/** The organisation run in this tab (progress) and the run being viewed. History lives in IndexedDB. */
export const useOrganiseStore = create<OrganiseState & OrganiseActions>()((set) => ({
  status: 'idle',
  sessionId: null,
  progress: null,
  preview: null,
  previewLoading: false,
  view: null,

  setPreview: (preview, loading = false) => set({ preview, previewLoading: loading }),
  begin: (sessionId) => set({ status: 'running', sessionId, progress: null }),
  setProgress: (progress) => set({ progress }),
  setCancelling: () => set((s) => (s.status === 'running' ? { status: 'cancelling' } : s)),
  finish: (view) => set({ status: 'idle', sessionId: null, progress: null, view }),
  showView: (view) => set({ view }),
}));
