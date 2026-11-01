import { ComponentPropsWithoutRef, useEffect, useRef } from "react";

/** Native dismissal and visible buttons share the same cleanup path. */
export function Dialog({ onDismiss, busy = false, children, ...props }: Omit<ComponentPropsWithoutRef<"dialog">, "onCancel" | "onClose" | "open"> & { onDismiss: () => void; busy?: boolean }) {
    const ref = useRef<HTMLDialogElement>(null);
    const latest = useRef({ onDismiss, busy }); latest.current = { onDismiss, busy };
    useEffect(() => {
        const element = ref.current!, previous = document.activeElement;
        element.showModal();
        return () => { element.close(); if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
    }, []);
    return <dialog {...props} ref={ref} onCancel={event => { event.preventDefault(); if (!latest.current.busy) latest.current.onDismiss(); }}
        onClose={() => { if (!ref.current?.isConnected || ref.current.open) return; if (latest.current.busy) ref.current.showModal(); else latest.current.onDismiss(); }}>{children}</dialog>;
}
