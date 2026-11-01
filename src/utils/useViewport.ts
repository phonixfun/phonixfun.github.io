import { useEffect, useState } from "react";
export function usePortrait() {
    const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth);
    useEffect(() => {
        const update = () => setPortrait(window.innerHeight > window.innerWidth);
        const orientation = window.screen.orientation, viewport = window.visualViewport;
        window.addEventListener("resize", update); orientation?.addEventListener("change", update); viewport?.addEventListener("resize", update);
        return () => { window.removeEventListener("resize", update); orientation?.removeEventListener("change", update); viewport?.removeEventListener("resize", update); };
    }, []);
    return portrait;
}
