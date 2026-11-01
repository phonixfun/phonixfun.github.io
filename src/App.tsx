import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import "@styles/globals.css";
import { UI } from "@components/UI";
import { LangContextProvider, useText } from "@contexts/LangContext";
import { GraphicsContext } from "./contexts/GraphicsContext";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { useStore } from "./utils/useStore";
import { controller, useSession } from "./session/client";
import { recorder, useRecorder } from "./recording/client";
import styles from "./styles/Loading.module.css";

let graphicsModule: typeof import("./components/Game") | undefined;
export default function App() { return <LangContextProvider><Application /></LangContextProvider>; }
function Application() {
    const { scene } = useStore(), view = useSession(), t = useText();
    const [attempt, setAttempt] = useState(0), [readyKey, setReadyKey] = useState(""), [failedKey, setFailedKey] = useState("");
    const [retrying, setRetrying] = useState(false);
    // A rejected lazy import needs a fresh React.lazy instance to retry its chunk.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const Game = useMemo(() => lazy(() => import("./components/Game").then(module => { graphicsModule = module; return { default: module.Game }; })), [attempt]);
    const [environmentWarning, setEnvironmentWarning] = useState(false);
    const noticeRef = useRef<HTMLElement>(null), [noticeHeight, setNoticeHeight] = useState(0);
    const required = scene === "Game" && view.session?.board.phase.kind !== "finished";
    const visible = required || ["MainMenu", "ChooseTheme", "Credits"].includes(scene);
    useEffect(() => { if (!visible) setReadyKey(""); }, [visible]);
    const sceneKey = (required ? view.session?.id ?? "opening" : "menu") + ":" + attempt;
    const failed = failedKey === sceneKey;
    const ready = !required || (readyKey === sceneKey && !failed && !retrying);
    const showNotice = visible && (readyKey !== sceneKey || failed || environmentWarning);
    useLayoutEffect(() => {
        if (!showNotice || required) { setNoticeHeight(0); return; }
        const element = noticeRef.current;
        if (!element) return;
        const measure = () => setNoticeHeight(element.getBoundingClientRect().height + 24);
        measure();
        const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
        observer?.observe(element); window.addEventListener("resize", measure);
        return () => { observer?.disconnect(); window.removeEventListener("resize", measure); };
    }, [showNotice, required]);
    const onReady = useCallback(() => setReadyKey(sceneKey), [sceneKey]);
    const onError = useCallback(() => { setFailedKey(sceneKey); if (required) { controller.pause(); recorder.interrupt(); } }, [sceneKey, required]);
    const retry = () => setRetrying(true);
    useEffect(() => {
        if (!retrying) return;
        // This effect runs after the previous Canvas has unmounted; no live consumer owns these assets.
        graphicsModule?.resetGraphicsErrors();
        setEnvironmentWarning(false); setAttempt(value => value + 1); setRetrying(false);
    }, [retrying]);
    return <GraphicsContext.Provider value={{ ready, required, noticeHeight: showNotice && !required ? noticeHeight : 0 }}>
        {visible && !failed && !retrying && <ErrorBoundary key={sceneKey} fallback={null} onError={onError}>
            <Suspense fallback={null}><Game onReady={onReady} onError={onError} onEnvironmentError={() => setEnvironmentWarning(true)} /></Suspense>
        </ErrorBoundary>}
        <UI />
        {showNotice && <aside ref={noticeRef} className={required && (!ready || failed) ? styles.blocking : styles.notice} aria-live="polite">
            <div><p role={failed ? "alert" : "status"}>{failed ? t("Papan belum dapat dimuat. Periksa koneksi atau dukungan grafis perangkat, lalu coba lagi.") : readyKey !== sceneKey ? t("Menyiapkan papan, tekstur, dan gerakan…") : t("Latar hutan tidak tersedia. Permainan tetap dapat dilanjutkan dengan pencahayaan sederhana.")}</p>
                {(failed || environmentWarning) && <GraphicsRetry busy={view.busy} onRetry={retry} />}
            </div>
        </aside>}
    </GraphicsContext.Provider>;
}
function GraphicsRetry({ busy, onRetry }: { busy: boolean; onRetry: () => void }) {
    const capture = useRecorder(), t = useText();
    return <button disabled={busy || ["preparing", "recording", "finalizing", "saving"].includes(capture.phase)} onClick={onRetry}>{t("Coba muat grafis lagi")}</button>;
}
