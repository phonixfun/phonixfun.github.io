import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { DynamicDrawUsage, InstancedMesh, Matrix4 } from "three";
import { meshNode } from "../../utils/modelNode";
import useM_Shell from "@materials/M_Shell";
import { assetPath } from "@utils/Config";
import { Raycast } from "@utils/Raycast";
import { Session } from "../../session/model";
import { controller } from "../../session/client";
import { ShellMotion } from "../../game/shellMotion";

/** One instanced draw; only moving transforms are advanced, with no physics world. */
export function ShellPresentation({ session, active, detailed, shadows }: { session: Session; active: boolean; detailed: boolean; shadows: boolean }) {
    const mesh = useRef<InstancedMesh>(null);
    const gltf = useGLTF(assetPath(detailed ? "/meshes/Shell.glb" : "/meshes/Shell.mobile.glb"));
    const geometry = meshNode(gltf.nodes, "LP_Shell").geometry, material = useM_Shell();
    const initial = useRef(session);
    const motion = useMemo(() => new ShellMotion([...initial.current.board.pits.flat(2), ...initial.current.board.stores.flat(), ...initial.current.board.hand].sort()), []);
    const lastTick = useRef<number | null>(null), invalidate = useThree(s => s.invalidate), gl = useThree(s => s.gl);
    const board = session.board;
    function upload() {
        const array = mesh.current!.instanceMatrix.array;
        for (let i = 0; i < motion.ids.length; i++) {
            array[i * 16 + 12] = motion.positions[i * 3];
            array[i * 16 + 13] = motion.positions[i * 3 + 1];
            array[i * 16 + 14] = motion.positions[i * 3 + 2];
        }
        mesh.current!.instanceMatrix.needsUpdate = true;
        if (shadows) gl.shadowMap.needsUpdate = true;
    }
    useLayoutEffect(() => {
        const instance = mesh.current!, matrix = new Matrix4();
        instance.instanceMatrix.setUsage(DynamicDrawUsage);
        for (let i = 0; i < motion.ids.length; i++) instance.setMatrixAt(i, matrix.makeRotationY(i * 2.399));
        motion.checkpoint(initial.current.board);
        upload(); invalidate();
        // Mesh owns its instance buffer; geometry is loader-owned, material is hook-owned.
        // R3F's dispose={null} is applied to the instance; call the prototype explicitly.
        return () => {
            InstancedMesh.prototype.dispose.call(instance);
            gl.shadowMap.needsUpdate = true;
            invalidate();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [motion, invalidate]);
    useLayoutEffect(() => {
        if (motion.checkpoint(board)) upload();
        lastTick.current = active && motion.active ? performance.now() : null;
        invalidate();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [board, active, detailed, shadows, invalidate, motion]);
    useFrame(() => {
        if (!active || document.hidden || !motion.active) { lastTick.current = null; return; }
        // R3F's first delta includes idle time. This clock starts at the active checkpoint/resume.
        const now = performance.now(), delta = lastTick.current === null ? 0 : (now - lastTick.current) / 1000;
        const operation = motion.advance(delta);
        lastTick.current = now; upload();
        if (motion.active) invalidate();
        if (operation) controller.animationCompleted(session.id, operation);
    });
    return <instancedMesh ref={mesh} args={[undefined, undefined, motion.ids.length]} geometry={geometry} material={material} dispose={null}
        castShadow={shadows} receiveShadow={shadows} frustumCulled={false} raycast={Raycast.Disabled} />;
}
