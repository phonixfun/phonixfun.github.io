import { useEffect, useState } from "react";
export function usePageVisible() {
    const [visible, setVisible] = useState(() => !document.hidden);
    useEffect(() => {
        const change = () => setVisible(!document.hidden);
        document.addEventListener("visibilitychange", change);
        return () => document.removeEventListener("visibilitychange", change);
    }, []);
    return visible;
}
