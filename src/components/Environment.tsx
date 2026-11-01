import { Environment as Env, Plane, useEnvironment } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { Suspense, useLayoutEffect } from "react";
import useM_Ground from "@materials/M_Ground";
import { Raycast } from "@utils/Raycast";
import { ErrorBoundary } from "./ErrorBoundary";
import { graphicsProfile as profile } from "../utils/graphicsQuality";

function Fallback() { return <><color attach="background" args={["#233b31"]} /><hemisphereLight args={["#f3f1dc", "#344c35", 2]} /></>; }
function Forest() {
    const map = useEnvironment({ preset: "forest" }), invalidate = useThree(s => s.invalidate);
    // Environment mutates scene properties outside R3F's prop application.
    useLayoutEffect(() => { invalidate(); }, [map, invalidate]);
    return <Env map={map} background backgroundBlurriness={0.25} />;
}
let failed = false;
export function retryEnvironment() { if (failed) { useEnvironment.clear({ preset: "forest" }); failed = false; } }
export function Environment({ onError }: { onError: () => void }) {
    const ground = useM_Ground();
    return <>
        {profile.forest ? <ErrorBoundary fallback={<Fallback />} onError={() => { failed = true; onError(); }}>
            <Suspense fallback={<Fallback />}><Forest /></Suspense>
        </ErrorBoundary> : <Fallback />}
        <Plane args={[1, 1, 1, 1]} rotation-x={-Math.PI * 0.5} raycast={Raycast.Disabled}><primitive object={ground} attach="material" /></Plane>
        <directionalLight position={[-0.8, 1, -0.7]} castShadow={profile.shadows}
            shadow-mapSize={[profile.shadowSize, profile.shadowSize]}
            shadow-camera-left={-0.48} shadow-camera-right={0.48} shadow-camera-top={0.38} shadow-camera-bottom={-0.38}
            shadow-camera-near={0.1} shadow-camera-far={3} shadow-normalBias={0.0005} shadow-bias={-0.0001} />
    </>;
}
