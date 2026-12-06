/**
 * `beforeinstallprompt` is a Chromium-only, non-standard event and is not
 * part of TypeScript's DOM library.
 */
interface BeforeInstallPromptEvent extends Event {
  readonly platforms: readonly string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

interface WindowEventMap {
  beforeinstallprompt: BeforeInstallPromptEvent;
}

/** Injected by Vite at build time from package.json. */
declare const __APP_VERSION__: string;
