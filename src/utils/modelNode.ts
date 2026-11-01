import { Mesh, Object3D } from "three";
const loaded = new Set<Mesh>();
/** Called only after the old graphics tree has unmounted for an explicit retry. */
export function disposeModelResources() {
    for (const mesh of loaded) {
        mesh.geometry.dispose();
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose();
    }
    loaded.clear();
}
export function meshNode(nodes: Record<string, Object3D>, name: string): Mesh {
    const node = nodes[name];
    if (!(node instanceof Mesh) || !node.geometry?.attributes.position) throw new Error("Required model mesh is missing: " + name);
    loaded.add(node);
    return node;
}
