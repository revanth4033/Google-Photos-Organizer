import { getBrowserCapabilities, type BrowserCapabilities } from '@/lib/browser-support';

/** Static browser capabilities. They never change during a session, so no subscription is needed. */
export function useBrowserCapabilities(): BrowserCapabilities {
  return getBrowserCapabilities();
}
