import { create } from 'zustand';

/** Installation and service worker update state. Populated by PwaProvider. */
interface PwaState {
  /** Deferred `beforeinstallprompt` event; present only when Chrome considers the app installable. */
  readonly installPrompt: BeforeInstallPromptEvent | null;
  readonly isInstalled: boolean;
  readonly updateAvailable: boolean;
  /** Applies a waiting service worker and reloads. Set once the SW is registered. */
  readonly applyUpdate: (() => Promise<void>) | null;
}

interface PwaActions {
  setInstallPrompt: (event: BeforeInstallPromptEvent | null) => void;
  setInstalled: (installed: boolean) => void;
  setUpdate: (available: boolean, apply: (() => Promise<void>) | null) => void;
  dismissUpdate: () => void;
}

export const usePwaStore = create<PwaState & PwaActions>()((set) => ({
  installPrompt: null,
  isInstalled: false,
  updateAvailable: false,
  applyUpdate: null,

  setInstallPrompt: (installPrompt) => set({ installPrompt }),
  setInstalled: (isInstalled) => set(isInstalled ? { isInstalled, installPrompt: null } : { isInstalled }),
  setUpdate: (updateAvailable, applyUpdate) => set({ updateAvailable, applyUpdate }),
  dismissUpdate: () => set({ updateAvailable: false }),
}));
