import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ThemePreference } from '@/types';

/**
 * User preferences. Stored in localStorage (not IndexedDB) because they are
 * tiny and must be readable synchronously before first paint to avoid a
 * theme flash — see the inline script in index.html, which reads the same key.
 */
export const PREFERENCES_STORAGE_KEY = 'gpo:preferences';

interface PreferencesState {
  readonly theme: ThemePreference;
}

interface PreferencesActions {
  setTheme: (theme: ThemePreference) => void;
}

export const usePreferencesStore = create<PreferencesState & PreferencesActions>()(
  persist(
    (set) => ({
      theme: 'light',
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: PREFERENCES_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ theme }) => ({ theme }),
    },
  ),
);
