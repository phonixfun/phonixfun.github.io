import { Canvas } from "@react-three/fiber";
import { CameraControls, Preload } from "@react-three/drei";
import { Suspense, useEffect, useRef } from "react";
import { Physics } from "@react-three/rapier";
import CameraControlsImpl from "camera-controls";
import GameBoard from "@meshes/GameBoard";
import { Raycast } from "@utils/Raycast";
import { useStore } from "@utils/useStore";
import { useSession } from "../session/client";
import { Environment } from "./Environment";
import { ShellPresentation } from "./board/ShellPresentation";
import { PitTargets } from "./board/PitTargets";

export function Game() {
    const { scene } = useStore();
    const view = useSession();
    return <Canvas shadows flat gl={{ antialias: true }} dpr={[1, 1.5]} camera={{ position: [0, 0.6, -0.2], fov: 50, near: 0.01, far: 10 }}
        style={{ position: "fixed", width: "100%", height: "100%", touchAction: "none" }}>
        <Suspense fallback={null}>
            <Environment />
            <GameBoard raycast={Raycast.Disabled} castShadow receiveShadow />
            <Physics timeStep={1 / 60} paused={scene !== "Game" || view.paused || !!view.error}>
                {scene === "Game" && view.session && <ShellPresentation key={view.session.id} session={view.session} />}
            </Physics>
            {scene === "Game" && <PitTargets />}
        </Suspense>
        <Camera playing={scene === "Game"} />
        <Preload all />
    </Canvas>;
}
function Camera({ playing }: { playing: boolean }) {
    const controls = useRef<CameraControlsImpl>(null);
    useEffect(() => {
        if (playing) controls.current?.setLookAt(0.01, 0.6, -0.2, 0, 0, 0, true);
        else controls.current?.setLookAt(0.1, 0.3, -0.5, 0, 0, 0.2, true);
    }, [playing]);
    return <CameraControls ref={controls} mouseButtons={{ left: 0, middle: 0, right: 0, wheel: 0 }} touches={{ one: 0, two: 0, three: 0 }} />;
}
