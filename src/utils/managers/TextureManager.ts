import { LinearFilter, LinearMipmapLinearFilter, NearestFilter, NoColorSpace, RepeatWrapping, Texture, Vector2 } from "three";

export type TextureConfig = Pick<Texture, "wrapS" | "wrapT" | "magFilter" | "minFilter" | "anisotropy" | "channel" | "colorSpace" | "flipY" | "generateMipmaps" | "rotation" | "offset" | "repeat" | "center">;
export interface TextureLease { texture: Texture; users: number; timer?: ReturnType<typeof setTimeout> }
const pools = new WeakMap<Texture, Map<string, TextureLease>>();
const defaults: TextureConfig = {
    wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter,
    anisotropy: 1, channel: 0, colorSpace: NoColorSpace, flipY: false, generateMipmaps: true, rotation: 0,
    offset: new Vector2(), repeat: new Vector2(1, 1), center: new Vector2(),
};
export function textureKey(config: Partial<TextureConfig>) {
    return JSON.stringify(Object.entries(config).sort(([a], [b]) => a.localeCompare(b)));
}
/** Loader sources belong to useLoader's cache. Configured clones belong to mounted consumers. */
export function managedTexture(source: Texture, config: Partial<TextureConfig> = {}) {
    const resolved = { ...defaults, ...config };
    if (!resolved.generateMipmaps && resolved.minFilter !== NearestFilter) resolved.minFilter = LinearFilter;
    if (resolved.minFilter === LinearFilter || resolved.minFilter === NearestFilter) resolved.generateMipmaps = false;
    const key = textureKey(resolved);
    let pool = pools.get(source);
    if (!pool) { pool = new Map(); pools.set(source, pool); }
    let lease = pool.get(key);
    if (!lease) {
        const texture = source.clone();
        Object.assign(texture, resolved, { offset: resolved.offset.clone(), repeat: resolved.repeat.clone(), center: resolved.center.clone() });
        texture.needsUpdate = true;
        lease = { texture, users: 0 }; pool.set(key, lease);
        // Abandoned Suspense renders never retain a lease. Do not keep their clones indefinitely.
        const unused = lease;
        unused.timer = setTimeout(() => { if (!unused.users) { unused.texture.dispose(); if (pool!.get(key) === unused) pool!.delete(key); } }, 1000);
    }
    const entry = lease;
    return {
        texture: entry.texture,
        retain() {
            if (entry.timer) clearTimeout(entry.timer);
            // A Suspense render may commit after an unused clone was released.
            if (pool!.get(key) !== entry) { pool!.set(key, entry); entry.texture.needsUpdate = true; }
            entry.users++;
            return () => {
                entry.users--;
                if (entry.users === 0) entry.timer = setTimeout(() => {
                    if (entry.users === 0) { entry.texture.dispose(); if (pool!.get(key) === entry) pool!.delete(key); }
                }, 0);
            };
        },
    };
}
