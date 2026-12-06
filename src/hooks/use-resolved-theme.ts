import { usePreferencesStore } from '@/stores';
import type { ResolvedTheme } from '@/types';
import { useMediaQuery } from './use-media-query';

/** The theme actually in effect, resolving `system` against the OS setting. */
export function useResolvedTheme(): ResolvedTheme {
  const preference = usePreferencesStore((s) => s.theme);
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  if (preference === 'system') return systemDark ? 'dark' : 'light';
  return preference;
}
