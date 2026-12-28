import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      // boot.ts registers /sw.js once the menu is idle.
      injectRegister: false,
      includeAssets: ['favicon.png'],
      manifest: {
        name: 'Feral Myth: Realms',
        short_name: 'FMR',
        description: 'Libera la isla aldea a aldea, reúne un ejército y toma la Corona de Ceniza.',
        lang: 'es',
        theme_color: '#14100d',
        background_color: '#14100d',
        id: '/',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        display_override: ['standalone', 'fullscreen', 'minimal-ui', 'browser'],
        orientation: 'any',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        // Everything the game needs, so that later visits work offline.
        globPatterns: ['index.html', 'assets/*.{js,css}', 'realm/*', 'realm/ui/*'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            // What people say is brought as they say it; its name changes with it.
            urlPattern: /\/realm\/voces\//,
            handler: 'CacheFirst',
            options: { cacheName: 'voces', expiration: { maxEntries: 220, purgeOnQuotaError: true } },
          },
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@fmr/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    host: true,
    fs: {
      // Allow serving files from the monorepo root (for @fmr/shared)
      allow: [fileURLToPath(new URL('../../', import.meta.url))],
    },
  },
  worker: { format: 'es' },
  build: {
    outDir: 'dist',
    target: 'es2020',
  },
});
