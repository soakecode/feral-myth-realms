/** Stands in for `virtual:pwa-register` in the /clasico build, which shares the island game's service worker. */
export function registerSW(_options?: { immediate?: boolean }): void {
  if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
}
