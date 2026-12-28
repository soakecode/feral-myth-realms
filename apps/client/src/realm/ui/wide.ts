/** The whole screen and lying down, where the browser lets a page ask for it. */
export const wide = async (on = true) => {
  try {
    if (!on) { await document.exitFullscreen(); return; }
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape');
  } catch { /* it stays as it was */ }
};
