import type { ReactNode } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AppBootstrap } from './AppBootstrap';
import { PwaProvider } from './PwaProvider';
import { ThemeProvider } from './ThemeProvider';

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <TooltipProvider delayDuration={400}>
        <PwaProvider />
        <AppBootstrap />
        {children}
        {/* Offset keeps toasts clear of the sticky Continue bar on New Backup. */}
        <Toaster position="bottom-right" offset={{ bottom: 96, right: 24 }} closeButton />
      </TooltipProvider>
    </ThemeProvider>
  );
}
