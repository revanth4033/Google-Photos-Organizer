import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

/**
 * Generates all PWA icons from public/icon-source.svg.
 * Run `npm run generate-pwa-assets` after replacing the source artwork.
 */
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0.3, resizeOptions: { background: '#18181b' } },
    apple: { ...minimal2023Preset.apple, padding: 0.3, resizeOptions: { background: '#18181b' } },
  },
  images: ['public/icon-source.svg'],
});
