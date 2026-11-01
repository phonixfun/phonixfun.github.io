let generation = 0;
/** Call from the Start/Resume gesture; late completion cannot change an abandoned screen. */
export async function fullscreenLandscape(stillPlaying: () => boolean) {
    const request = ++generation;
    try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.(); } catch { /* Try orientation independently. */ }
    if (request !== generation || !stillPlaying()) { if (!stillPlaying()) exitFullscreen(); return; }
    try { await (window.screen.orientation as ScreenOrientation & { lock?: (orientation: string) => Promise<void> })?.lock?.("landscape"); } catch { /* Keep the manual-rotation prompt. */ }
    if (request !== generation || !stillPlaying()) { if (!stillPlaying()) exitFullscreen(); }
}
export function exitFullscreen() {
    ++generation;
    try { if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined); } catch { /* Unsupported API. */ }
    try { window.screen.orientation?.unlock?.(); } catch { /* Unsupported API. */ }
}
