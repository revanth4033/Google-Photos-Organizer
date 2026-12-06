import { CheckCircle2, Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { usePwaStore } from '@/stores';

/**
 * Shows "Install app" only when Chrome has fired `beforeinstallprompt`
 * (i.e. the app meets installability criteria and isn't installed yet).
 */
export function InstallAppButton() {
  const installPrompt = usePwaStore((s) => s.installPrompt);
  const isInstalled = usePwaStore((s) => s.isInstalled);
  const setInstallPrompt = usePwaStore((s) => s.setInstallPrompt);

  if (isInstalled) {
    return (
      <p className="flex items-center gap-2 px-2.5 text-caption text-muted-foreground">
        <CheckCircle2 aria-hidden className="size-3.5 text-success" />
        Running as an installed app
      </p>
    );
  }

  if (!installPrompt) return null;

  const install = async () => {
    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      // A prompt event can only be used once.
      setInstallPrompt(null);
      if (outcome === 'dismissed') {
        toast.info('You can install later from the install icon in Chrome’s address bar.');
      }
    } catch (error) {
      console.error('Install prompt failed', error);
      setInstallPrompt(null);
    }
  };

  return (
    <Button variant="outline" size="sm" className="w-full justify-start" onClick={() => void install()}>
      <Download />
      Install app
    </Button>
  );
}
