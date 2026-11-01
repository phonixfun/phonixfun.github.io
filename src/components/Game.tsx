import { Canvas, useThree } from "@react-three/fiber";
import { CameraControls, useGLTF } from "@react-three/drei";
import { Suspense, useEffect, useRef } from "react";
import { Physics } from "@react-three/rapier";
import CameraControlsImpl from "camera-controls";
import GameBoard from "@meshes/GameBoard";
import { Raycast } from "@utils/Raycast";
import { assetPath } from "@utils/Config";
import { useStore } from "@utils/useStore";
import { useSession } from "../session/client";
import { useGraphics } from "../contexts/GraphicsContext";
import { Environment } from "./Environment";
import { ShellPresentation } from "./board/ShellPresentation";
import { PitTargets } from "./board/PitTargets";
import { clearTextureLoads } from "../utils/useTexture";
import { disposeModelResources } from "../utils/modelNode";
import { retryEnvironment } from "./Environment";

// Renderer-only configuration: URL helpers used by forms must not import Three.js.
useGLTF.setDecoderPath(assetPath("/libs/draco/"));

export function resetGraphicsErrors() {
    disposeModelResources();
    useGLTF.clear(assetPath("/meshes/GameBoard.glb")); useGLTF.clear(assetPath("/meshes/Shell.glb"));
    clearTextureLoads(); retryEnvironment();
}
export function Game({ onReady, onError, onEnvironmentError }: { onReady: () => void; onError: () => void; onEnvironmentError: () => void }) {
    const { scene } = useStore(), view = useSession(), graphics = useGraphics();
    return <Canvas shadows flat gl={{ antialias: true }} dpr={[1, 1.5]} camera={{ position: [0, 0.6, -0.2], fov: 50, near: 0.01, far: 10 }}
        style={{ position: "fixed", width: "100%", height: "100%", touchAction: "none" }}>
        <Suspense fallback={null}>
            <Environment onError={onEnvironmentError} />
            <GameBoard raycast={Raycast.Disabled} castShadow receiveShadow />
            <Physics timeStep={1 / 60} paused={scene !== "Game" || !graphics.ready || view.paused || !!view.error}>
                {scene === "Game" && view.session && <ShellPresentation key={view.session.id} session={view.session} />}
            </Physics>
            {scene === "Game" && <PitTargets />}
            <Ready onReady={onReady} onError={onError} />
        </Suspense>
        <Camera playing={scene === "Game"} />
    </Canvas>;
}
function Ready({ onReady, onError }: { onReady: () => void; onError: () => void }) {
    const gl = useThree(state => state.gl);
    useEffect(() => { onReady(); }, [onReady]);
    useEffect(() => {
        const lost = (event: Event) => { event.preventDefault(); onError(); };
        gl.domElement.addEventListener("webglcontextlost", lost);
        return () => gl.domElement.removeEventListener("webglcontextlost", lost);
    }, [gl, onError]);
    return null;
}
function Camera({ playing }: { playing: boolean }) {
    const controls = useRef<CameraControlsImpl>(null);
    const aspect = useThree(state => state.size.width / state.size.height);
    useEffect(() => {
        const distance = Math.max(1, 1.8 / aspect);
        if (playing) controls.current?.setLookAt(0.01, 0.6 * distance, -0.2 * distance, 0, 0, 0, false);
        else controls.current?.setLookAt(0.1, 0.3 * distance, -0.5 * distance, 0, 0, 0.2, false);
    }, [playing, aspect]);
    return <CameraControls ref={controls} mouseButtons={{ left: 0, middle: 0, right: 0, wheel: 0 }} touches={{ one: 0, two: 0, three: 0 }} />;
}
