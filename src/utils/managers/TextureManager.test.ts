import { expect, it, jest, afterEach } from "@jest/globals";
import { LinearFilter, LinearMipmapLinearFilter, NearestFilter, Texture, Vector2 } from "three";
import { managedTexture } from "./TextureManager";
afterEach(() => { jest.useRealTimers(); });
it("shares equivalent configurations, protects other consumers, and disposes only the owned clone", () => {
    jest.useFakeTimers();
    const source = new Texture(), original = jest.spyOn(source, "dispose");
    const a = managedTexture(source, { repeat: new Vector2(3, 3) }), b = managedTexture(source, { repeat: new Vector2(3, 3) });
    expect(a.texture).toBe(b.texture);
    const dispose = jest.spyOn(a.texture, "dispose"), releaseA = a.retain(), releaseB = b.retain();
    releaseA(); jest.runOnlyPendingTimers(); expect(dispose).not.toHaveBeenCalled();
    releaseB(); jest.runOnlyPendingTimers(); expect(dispose).toHaveBeenCalledTimes(1); expect(original).not.toHaveBeenCalled();
    expect(managedTexture(source, { repeat: new Vector2(3, 3) }).texture).not.toBe(a.texture);
    jest.runOnlyPendingTimers();
});
it("isolates vector/configuration changes and survives StrictMode cleanup followed by setup", () => {
    jest.useFakeTimers();
    const source = new Texture(), repeat = new Vector2(3, 3), a = managedTexture(source, { repeat });
    const dispose = jest.spyOn(a.texture, "dispose"), release = a.retain();
    repeat.x = 8; expect(a.texture.repeat.x).toBe(3);
    const b = managedTexture(source, { repeat }); expect(b.texture).not.toBe(a.texture);
    release(); const releaseAgain = a.retain(); jest.runOnlyPendingTimers(); expect(dispose).not.toHaveBeenCalled();
    releaseAgain(); jest.runOnlyPendingTimers(); expect(dispose).toHaveBeenCalledTimes(1);
});
it("matches mipmap generation to filtering and frees abandoned render leases", () => {
    jest.useFakeTimers();
    const source = new Texture(), a = managedTexture(source), b = managedTexture(source, { minFilter: LinearFilter });
    expect(a.texture.minFilter).toBe(LinearMipmapLinearFilter); expect(a.texture.generateMipmaps).toBe(true);
    expect(b.texture.generateMipmaps).toBe(false);
    expect(managedTexture(source, { minFilter: NearestFilter }).texture.generateMipmaps).toBe(false);
    expect(managedTexture(source, { generateMipmaps: false, minFilter: LinearMipmapLinearFilter }).texture.minFilter).toBe(LinearFilter);
    const dispose = jest.spyOn(a.texture, "dispose"); jest.runOnlyPendingTimers(); expect(dispose).toHaveBeenCalledTimes(1);
});
