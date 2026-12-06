/** True when running as an installed PWA window rather than a browser tab. */
export function isStandaloneDisplayMode(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches;
}
