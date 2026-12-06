import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { contentSecurityPolicy } from './config/csp-plugin.ts';
import { manifest } from './src/pwa/manifest.ts';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    tailwindcss(),
    contentSecurityPolicy(),
    VitePWA({
      // 'prompt' rather than 'autoUpdate': a silent reload could interrupt a
      // long-running local processing job in later phases. The user decides
      // when to apply an update (see src/components/shared/pwa-update-banner).
      registerType: 'prompt',
      injectRegister: false, // registered explicitly via useRegisterSW
      strategies: 'generateSW',
      manifest,
      workbox: {
        // App shell only. Media files and archives are never cached.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,webmanifest}'],
        // Inter's non-Latin subsets are fetched by the browser only when such
        // characters appear (CSS unicode-range); system fonts cover them offline.
        globIgnores: ['**/inter-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2', 'icon-source.svg'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: false,
        skipWaiting: false,
      },
      devOptions: {
        // Enable with `VITE_PWA_DEV=true npm run dev` to debug the SW in development.
        enabled: process.env.VITE_PWA_DEV === 'true',
        type: 'module',
        navigateFallback: 'index.html',
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    target: 'es2023',
    sourcemap: true,
    rolldownOptions: {
      output: {
        // Framework code changes rarely; keeping it in its own chunks means an
        // app update doesn't invalidate it in the service worker cache.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/, priority: 20 },
            { name: 'ui', test: /node_modules[\\/](@radix-ui|radix-ui|@floating-ui|sonner|lucide-react|react-remove-scroll[^\\/]*|aria-hidden|tailwind-merge)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
});
