import { useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { InstancedRigidBodies, RapierRigidBody, RigidBody, useBeforePhysicsStep } from "@react-three/rapier";
import { Mesh } from "three";
import useM_Shell from "@materials/M_Shell";
import { assetPath } from "@utils/Config";
import { Raycast } from "@utils/Raycast";
import { Session } from "../../session/model";
import { controller } from "../../session/client";
import { boardPositions, motionDuration, motionPoint, Point, shellPosition } from "../../game/presentation";

/** Bodies and movement cursors live here, never in reactive application state. */
export function ShellPresentation({ session }: { session: Session }) {
    const bodies = useRef<RapierRigidBody[]>([]), hand = useRef<RapierRigidBody>(null);
    const gltf = useGLTF(assetPath("/meshes/Shell.glb"));
    const geometry = (Object.values(gltf.nodes).find(node => node instanceof Mesh) as Mesh).geometry;
    const material = useM_Shell();
    const initial = useRef(session);
    const ids = useMemo(() => [...initial.current.board.pits.flat(2), ...initial.current.board.stores.flat(), ...initial.current.board.hand].sort(), []);
    const index = useMemo(() => new Map(ids.map((id, index) => [id, index])), [ids]);
    const instances = useMemo(() => ids.map((key, index) => ({ key, position: [0, 0, 0] as [number, number, number], rotation: [0, index * 2.399, 0] as [number, number, number] })), [ids]);
    const rotations = useRef<Array<{ x: number; y: number; z: number; w: number }>>([]);
    const runtime = useRef<{ key: string; elapsed: number; sent: boolean; from: Map<string, Point>; to: Map<string, Point> }>({ key: "", elapsed: 0, sent: false, from: new Map(), to: new Map() });
    const point = useRef<Point>({ x: 0, y: 0, z: 0 });
    useBeforePhysicsStep(world => {
        const view = controller.getSnapshot();
        if (view.session?.id !== session.id || view.paused || view.error || bodies.current.length !== ids.length) return;
        const board = view.session.board, phase = board.phase;
        const key = `${session.id}:${board.sequence}:${phase.kind}`;
        const motion = runtime.current;
        if (motion.key !== key) {
            motion.key = key; motion.elapsed = 0; motion.sent = false; motion.to = boardPositions(board); motion.from.clear();
            if (!rotations.current.length) rotations.current = bodies.current.map(body => ({ ...body.rotation() }));
            // A committed checkpoint is a deliberate placement boundary. Correct visual drift here.
            for (const [id, position] of motion.to) {
                const body = bodies.current[index.get(id)!];
                body.setTranslation(position, true); body.setNextKinematicTranslation(position);
                body.setRotation(rotations.current[index.get(id)!], true); body.setNextKinematicRotation(rotations.current[index.get(id)!]);
                body.setLinvel({ x: 0, y: 0, z: 0 }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true);
                body.resetForces(true); body.resetTorques(true);
            }
            if (phase.kind === "animating") {
                phase.transfer.moving.forEach((id, i) => {
                    const position = shellPosition(phase.transfer.from, i, phase.transfer.kind === "drop");
                    motion.from.set(id, position);
                    bodies.current[index.get(id)!].setTranslation(position, true);
                });
                hand.current?.setTranslation(shellPosition(phase.transfer.from, 0, true), true);
            }
        }
        if (phase.kind !== "animating" || motion.sent || view.busy) return;
        motion.elapsed = Math.min(motionDuration(phase.transfer), motion.elapsed + Math.min(world.timestep, 1 / 15));
        const t = motion.elapsed / motionDuration(phase.transfer);
        for (const id of phase.transfer.moving) bodies.current[index.get(id)!].setNextKinematicTranslation(motionPoint(motion.from.get(id)!, motion.to.get(id)!, t, point.current));
        hand.current?.setNextKinematicTranslation(motionPoint(shellPosition(phase.transfer.from, 0, true), shellPosition(phase.transfer.to, 0, true), t, point.current));
        if (t >= 1) { motion.sent = true; controller.animationCompleted(session.id, phase.operationId); }
    });
    return <>
        <InstancedRigidBodies ref={bodies} instances={instances} type="kinematicPosition" colliders={false}>
            <instancedMesh args={[geometry, material, ids.length]} castShadow receiveShadow raycast={Raycast.Disabled} />
        </InstancedRigidBodies>
        <RigidBody ref={hand} type="kinematicPosition" colliders={false}><group /></RigidBody>
    </>;
}
