import { create } from 'zustand';
import type { DestinationFolder, DestinationState, SourceFolder, SourceState, WorkflowStep } from '@/types';

/**
 * In-memory state for the backup currently being set up: the extracted
 * Takeout folder (source), the destination folder, and the workflow step.
 * Both folder handles are persisted separately in IndexedDB (see lib/storage)
 * and restored at startup by `restoreSource` / `restoreDestination`.
 */
interface BackupDraftState {
  readonly source: SourceState;
  readonly destination: DestinationState;
  readonly step: WorkflowStep;
}

interface BackupDraftActions {
  setSource: (source: SourceState) => void;
  updateSourceFolder: (patch: Partial<Omit<SourceFolder, 'handle' | 'name'>>) => void;
  setDestination: (destination: DestinationState) => void;
  updateDestinationFolder: (patch: Partial<Omit<DestinationFolder, 'handle' | 'name'>>) => void;
  setStep: (step: WorkflowStep) => void;
}

export type BackupDraftStore = BackupDraftState & BackupDraftActions;

const initialState: BackupDraftState = {
  source: { status: 'empty' },
  destination: { status: 'empty' },
  step: 'select-sources',
};

export const useBackupDraftStore = create<BackupDraftStore>()((set) => ({
  ...initialState,

  setSource: (source) => set({ source }),

  updateSourceFolder: (patch) =>
    set((state) =>
      state.source.status === 'selected' ? { source: { status: 'selected', folder: { ...state.source.folder, ...patch } } } : state,
    ),

  setDestination: (destination) => set({ destination }),

  updateDestinationFolder: (patch) =>
    set((state) =>
      state.destination.status === 'selected'
        ? { destination: { status: 'selected', folder: { ...state.destination.folder, ...patch } } }
        : state,
    ),

  setStep: (step) => set({ step }),
}));

/** Selector: can the user start a scan? (Permissions are re-requested on click if needed.) */
export function selectCanStartScan(state: BackupDraftState): boolean {
  return (
    state.source.status === 'selected' &&
    state.source.folder.permission !== 'denied' &&
    state.destination.status === 'selected' &&
    state.destination.folder.permission !== 'denied'
  );
}
