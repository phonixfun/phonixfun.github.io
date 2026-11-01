import { useLoader } from "@react-three/fiber";
import { useLayoutEffect, useMemo } from "react";
import { TextureLoader } from "three";
import { assetPath } from "./Config";
import { managedTexture, TextureConfig, textureKey } from "./managers/TextureManager";

export interface TextureRequest { name: string; config?: Partial<TextureConfig> }
const requestsSeen = new Map<string, string[]>();
export function clearTextureLoads() { requestsSeen.forEach(urls => useLoader.clear(TextureLoader, urls)); requestsSeen.clear(); }
/** One unconditional loader hook; absent maps make no placeholder network requests. */
export function useTextures(requests: TextureRequest[]) {
    const urls = requests.map(request => assetPath("/textures/" + request.name));
    requestsSeen.set(JSON.stringify(urls), urls);
    const sources = useLoader(TextureLoader, urls);
    const key = requests.map((request, index) => sources[index].uuid + textureKey(request.config ?? {})).join("|");
    // Value-based configuration, not callers' newly allocated Color/Vector objects, controls ownership.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const leases = useMemo(() => requests.map((request, index) => managedTexture(sources[index], request.config)), [key]);
    useLayoutEffect(() => { const release = leases.map(lease => lease.retain()); return () => release.forEach(fn => fn()); }, [leases]);
    return useMemo(() => leases.map(lease => lease.texture), [leases]);
}
