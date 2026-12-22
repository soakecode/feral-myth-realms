import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';

/** The earlier online game (Phaser + Colyseus). Runs locally with `npm run dev:clasico`; it is not published. */
export default defineConfig({
  publicDir: 'public-clasico',
  resolve: {
    alias: {
      '@fmr/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
      'virtual:pwa-register': fileURLToPath(new URL('./src/registerSW.ts', import.meta.url)),
    },
  },
  server: {
    port: 5174,
    open: '/clasico.html',
    fs: { allow: [fileURLToPath(new URL('../../', import.meta.url))] },
  },
  build: {
    outDir: 'dist-clasico',
    target: 'es2020',
    chunkSizeWarningLimit: 4000,
    rollupOptions: { input: fileURLToPath(new URL('./clasico.html', import.meta.url)) },
  },
});
