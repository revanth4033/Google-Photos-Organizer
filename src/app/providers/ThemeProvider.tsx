import { useEffect, type ReactNode } from 'react';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

const THEME_COLORS = { light: '#fafafa', dark: '#0f0f11' } as const;

/** Applies the resolved theme to <html> and keeps the browser chrome colour in sync. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useResolvedTheme();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
  }, [theme]);

  return children;
}
