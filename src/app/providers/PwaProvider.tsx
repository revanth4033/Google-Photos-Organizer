import { useEffect } from 'react';
import { toast } from 'sonner';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { isStandaloneDisplayMode } from '@/lib/browser-support';
import { usePwaStore } from '@/stores';

/** Checks for a new app version every hour while the app is open. */
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;
let updateTimer: number | undefined;

/**
 * Wires browser PWA events into the PWA store:
 * - service worker registration and "update available" state
 * - the deferred `beforeinstallprompt` event used by InstallAppButton
 * - installed / standalone detection
 */
export function PwaProvider() {
  const { setInstallPrompt, setInstalled, setUpdate } = usePwaStore.getState();

  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration || updateTimer !== undefined) return;
      updateTimer = window.setInterval(() => {
        if (navigator.onLine) void registration.update();
      }, UPDATE_CHECK_INTERVAL_MS);
    },
    onRegisterError(error: unknown) {
      console.error('Service worker registration failed', error);
    },
  });

  useEffect(() => {
    setUpdate(needRefresh, needRefresh ? () => updateServiceWorker(true) : null);
  }, [needRefresh, setUpdate, updateServiceWorker]);

  useEffect(() => {
    if (!offlineReady) return;
    toast.success('Ready to work offline', {
      description: 'The app is cached on this device and will open without a connection.',
    });
    setOfflineReady(false);
  }, [offlineReady, setOfflineReady]);

  useEffect(() => {
    setInstalled(isStandaloneDisplayMode());

    const onBeforeInstallPrompt = (event: BeforeInstallPromptEvent) => {
      event.preventDefault(); // show our own install affordance instead of the mini-infobar
      setInstallPrompt(event);
    };
    const onAppInstalled = () => {
      setInstalled(true);
      toast.success('Photos Organizer installed', { description: 'You can now open it from your Dock or Launchpad.' });
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [setInstallPrompt, setInstalled]);

  return null;
}
