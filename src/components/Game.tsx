import { Canvas, RootState, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Suspense, useEffect, useLayoutEffect } from "react";
import GameBoard from "@meshes/GameBoard";
import { Raycast } from "@utils/Raycast";
import { assetPath } from "@utils/Config";
import { useStore } from "@utils/useStore";
import { useSession } from "../session/client";
import { useGraphics } from "../contexts/GraphicsContext";
import { Environment, retryEnvironment } from "./Environment";
import { ShellPresentation } from "./board/ShellPresentation";
import { PitTargets } from "./board/PitTargets";
import { clearTextureLoads } from "../utils/useTexture";
import { disposeModelResources } from "../utils/modelNode";
import { graphicsProfile as profile } from "../utils/graphicsQuality";
import { usePageVisible } from "../utils/usePageVisible";

// Renderer-only configuration: forms do not import Three.js.
useGLTF.setDecoderPath(assetPath("/libs/draco/"));

export function resetGraphicsErrors() {
    disposeModelResources();
    for (const name of ["GameBoard.glb", "Shell.glb", "Shell.mobile.glb"]) useGLTF.clear(assetPath("/meshes/" + name));
    clearTextureLoads(); retryEnvironment();
}
export function Game({ onReady, onError, onEnvironmentError, onCreated }: { onReady: () => void; onError: () => void; onEnvironmentError: () => void; onCreated?: (state: RootState) => void }) {
    const { scene } = useStore(), view = useSession(), graphics = useGraphics();
    const visible = usePageVisible();
    const active = visible && graphics.ready && !view.paused && !view.busy && !view.error;
    return <Canvas onCreated={onCreated} shadows={profile.shadows} flat gl={{ antialias: true }} dpr={[1, profile.dpr]}
        frameloop={visible ? "demand" : "never"} camera={{ position: [0, 0.6, -0.2], fov: 50, near: 0.01, far: 10 }}
        style={{ position: "fixed", width: "100%", height: "100%", touchAction: "none" }}>
        <RenderPolicy />
        <Suspense fallback={null}>
            <Environment onError={onEnvironmentError} />
            <GameBoard raycast={Raycast.Disabled} castShadow={profile.shadows} receiveShadow={profile.shadows} />
            {scene === "Game" && view.session && <ShellPresentation key={view.session.id} session={view.session} active={active} detailed={profile.detailedShells} shadows={profile.shadows} />}
            {scene === "Game" && <PitTargets />}
            <Ready onReady={onReady} onError={onError} />
        </Suspense>
        <Camera playing={scene === "Game"} />
    </Canvas>;
}
function RenderPolicy() {
    const gl = useThree(s => s.gl), invalidate = useThree(s => s.invalidate);
    useLayoutEffect(() => { gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = true; invalidate(); }, [gl, invalidate]);
    return null;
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
/** These views have always snapped into place; no camera animation loop is needed. */
function Camera({ playing }: { playing: boolean }) {
    const camera = useThree(s => s.camera), invalidate = useThree(s => s.invalidate);
    const aspect = useThree(s => s.size.width / s.size.height);
    useLayoutEffect(() => {
        const distance = Math.max(1, 1.8 / aspect);
        if (playing) { camera.position.set(0.01, 0.6 * distance, -0.2 * distance); camera.lookAt(0, 0, 0); }
        else { camera.position.set(0.1, 0.3 * distance, -0.5 * distance); camera.lookAt(0, 0, 0.2); }
        camera.updateMatrixWorld(); invalidate();
    }, [playing, aspect, camera, invalidate]);
    return null;
}
