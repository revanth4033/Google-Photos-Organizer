import type { ManifestOptions } from 'vite-plugin-pwa';

/**
 * Web app manifest. Kept in its own module so it can be reviewed and tested
 * independently of the build configuration.
 *
 * Colours must match the light-theme tokens in src/styles/tokens.css.
 */
export const manifest: Partial<ManifestOptions> = {
  id: '/',
  name: 'Google Photos Organizer',
  short_name: 'Photos Organizer',
  description:
    'Organise Google Takeout exports into a year-based folder structure. Everything is processed locally in your browser.',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'any',
  theme_color: '#fafafa',
  background_color: '#fafafa',
  categories: ['photo', 'productivity', 'utilities'],
  lang: 'en',
  dir: 'ltr',
  icons: [
    { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
    { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
