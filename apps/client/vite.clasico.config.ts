import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';

/** Second pass of `npm run build`: adds the online game (Phaser) at /clasico without touching the island build. */
export default defineConfig({
  resolve: {
    alias: {
      '@fmr/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
      'virtual:pwa-register': fileURLToPath(new URL('./src/registerSW.ts', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    copyPublicDir: false,
    target: 'es2020',
    chunkSizeWarningLimit: 4000,
    rollupOptions: { input: fileURLToPath(new URL('./clasico.html', import.meta.url)) },
  },
});
