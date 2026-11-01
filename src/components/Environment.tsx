import { Environment as Env, Plane, useEnvironment } from "@react-three/drei";
import { Suspense } from "react";
import useM_Ground from "@materials/M_Ground";
import { Raycast } from "@utils/Raycast";
import { ErrorBoundary } from "./ErrorBoundary";

function Fallback() { return <><color attach="background" args={["#233b31"]} /><hemisphereLight args={["#f3f1dc", "#344c35", 2]} /></>; }
let failed = false;
export function retryEnvironment() { if (failed) { useEnvironment.clear({ preset: "forest" }); failed = false; } }
export function Environment({ onError }: { onError: () => void }) {
    const ground = useM_Ground();
    return <>
        <ErrorBoundary fallback={<Fallback />} onError={() => { failed = true; onError(); }}>
            <Suspense fallback={<Fallback />}><Env preset="forest" background backgroundBlurriness={0.25} /></Suspense>
        </ErrorBoundary>
        <Plane args={[1, 1, 1, 1]} rotation-x={-Math.PI * 0.5} raycast={Raycast.Disabled}><primitive object={ground} attach="material" /></Plane>
        <directionalLight position={[-3, 3, -3]} castShadow />
    </>;
}
