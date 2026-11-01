/** @jest-environment jsdom */
import { afterEach, expect, it, jest } from "@jest/globals";
import { fullscreenLandscape, exitFullscreen } from "./fullscreen";
afterEach(() => { exitFullscreen(); jest.restoreAllMocks(); });
function mocks() {
    const lock = jest.fn<Promise<void>, [string]>().mockResolvedValue(undefined), unlock = jest.fn();
    Object.defineProperty(window.screen, "orientation", { configurable: true, value: { lock, unlock } });
    const request = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
    Object.defineProperty(document.documentElement, "requestFullscreen", { configurable: true, value: request });
    return { lock, unlock, request };
}
it("tries orientation even when fullscreen is rejected", async () => {
    const { request, lock } = mocks(); request.mockRejectedValue(new Error("unsupported"));
    await fullscreenLandscape(() => true); expect(lock).toHaveBeenCalledWith("landscape");
});
it("does not lock orientation after leaving while fullscreen is pending", async () => {
    const { request, lock } = mocks(); let resolve!: () => void, playing = true;
    request.mockReturnValue(new Promise<void>(done => { resolve = done; }));
    const pending = fullscreenLandscape(() => playing); playing = false; exitFullscreen(); resolve(); await pending;
    expect(lock).not.toHaveBeenCalled();
});
