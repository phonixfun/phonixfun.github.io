import { useLayoutEffect, useMemo } from "react";
import { Material, MaterialParameters, MeshBasicMaterial, MeshBasicMaterialParameters, MeshStandardMaterial, MeshStandardMaterialParameters, SRGBColorSpace } from "three";
import { TextureConfig } from "./managers/TextureManager";
import { useTextures } from "./useTexture";

type MapName = "map" | "normalMap" | "roughnessMap" | "metalnessMap" | "aoMap" | "alphaMap" | "emissiveMap";
export type Maps = Record<MapName, string | [string, Partial<TextureConfig>?]>;
const colors: string[] = ["map", "emissiveMap"];
const disposal = new WeakMap<Material, ReturnType<typeof setTimeout>>();
/** The component owns its material; textures are leased separately and never disposed by a mesh. */
function useMaterial<M extends Material, P extends MaterialParameters>(Type: new (params?: P) => M, maps: Partial<Maps>, parameters: P): M {
    const entries = (Object.entries(maps) as [MapName, Maps[MapName]][]).filter(([, value]) => !!(Array.isArray(value) ? value[0] : value));
    const textures = useTextures(entries.map(([key, value]) => ({
        name: Array.isArray(value) ? value[0] : value,
        config: { ...(colors.includes(key) ? { colorSpace: SRGBColorSpace } : {}), ...(Array.isArray(value) ? value[1] : {}) },
    })));
    const material = useMemo(() => new Type(), [Type]);
    const params = { ...parameters, ...Object.fromEntries(entries.map(([key], index) => [key, textures[index]])) };
    const signature = JSON.stringify(parameters) + entries.map(([key], index) => key + textures[index].uuid).join("|");
    useLayoutEffect(() => {
        // Clear removed maps too, so dynamic material edits cannot leave stale textures.
        for (const key of ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "alphaMap", "emissiveMap"]) if (key in material) (material as any)[key] = null;
        material.setValues(params); material.needsUpdate = true;
    // signature includes every scalar/vector parameter and every texture identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [material, signature]);
    useLayoutEffect(() => {
        clearTimeout(disposal.get(material));
        return () => { disposal.set(material, setTimeout(() => { material.dispose(); disposal.delete(material); }, 0)); };
    }, [material]);
    return material;
}
export function useMeshBasicMaterial(maps: Partial<Maps>, parameters: MeshBasicMaterialParameters) { return useMaterial(MeshBasicMaterial, maps, parameters); }
export function useMeshStandardMaterial(maps: Partial<Maps>, parameters: MeshStandardMaterialParameters) { return useMaterial(MeshStandardMaterial, maps, parameters); }
