import { useText } from "../contexts/LangContext";
import { lazy, Suspense, useContext, useEffect, useState } from "react";
import { LangContext } from "@contexts/LangContext";
import { state, useStore } from "@utils/useStore";
import { Registration } from "./Registration";
import { controller, useSession } from "../session/client";
import { recorder, useRecorder } from "../recording/client";
import { RecordingPanel } from "./RecordingPanel";
import { Dialog } from "./Dialog";
import { ErrorBoundary } from "./ErrorBoundary";
import { useGraphics } from "../contexts/GraphicsContext";
import { fullscreenLandscape, exitFullscreen } from "../utils/fullscreen";
import { usePortrait } from "../utils/useViewport";
import { canSelect } from "../game/rules";
import { Seat } from "../game/model";
import styles from "@styles/UI.module.css";
import play from "../styles/Play.module.css";

const SavedSessions = lazy(() => import("../assessment/History").then(module => ({ default: module.SavedSessions })));
const SessionReview = lazy(() => import("./SessionReview").then(module => ({ default: module.SessionReview })));
const Tutorial = lazy(() => import("./Tutorial").then(module => ({ default: module.Tutorial })));

export async function resumeSession(id: string) {
    recorder.dispose();
    state.sessionId = id; state.scene = "Game";
    void fullscreenLandscape(() => state.scene === "Game" && state.sessionId === id);
    await controller.open(id);
}
function leave() {
    recorder.dispose(); controller.leave(); state.scene = "MainMenu"; exitFullscreen();
}
function review() {
    recorder.dispose(); controller.pause(); state.scene = "Review"; exitFullscreen();
}

export function UI() {
    const t = useText();
    const graphics = useGraphics();
    const { scene, sessionId } = useStore(), view = useSession();
    useEffect(() => {
        const pause = () => { controller.pause(); recorder.interrupt(); };
        const visibility = () => { if (document.hidden) pause(); };
        const hide = () => { pause(); recorder.dispose(); };
        document.addEventListener("visibilitychange", visibility);
        window.addEventListener("pagehide", hide);
        return () => { document.removeEventListener("visibilitychange", visibility); window.removeEventListener("pagehide", hide); recorder.dispose(); };
    }, []);
    useEffect(() => {
        if (scene === "Game" && view.session?.status === "assessment") review();
    }, [scene, view.session?.status]);
    let content;
    switch (scene) {
        case "Registration": content = <RegistrationScene />; break;
        case "ChooseTheme": content = <ThemeMenu />; break;
        case "SavedSessions": content = <SavedSessions onBack={leave} onResume={id => void resumeSession(id)} onReview={id => { state.sessionId = id; state.scene = "Review"; }} />; break;
        case "Credits": content = <Credits />; break;
        case "Tutorial": content = <Tutorial onBack={leave} />; break;
        case "Game": content = <GameUI />; break;
        case "Review": content = sessionId ? <SessionReview id={sessionId} onBack={leave} onResume={() => void resumeSession(sessionId)} /> : <MainMenu />; break;
        default: content = <MainMenu />;
    }
    return <div className={styles.ui} style={{ bottom: graphics.noticeHeight }}><div className={[styles.blur, scene === "Game" ? styles.off : styles.strong].join(" ")}>
        <ErrorBoundary key={scene} fallback={<div className={styles.loading}><p role="alert">{t("Halaman belum dapat dimuat. Periksa koneksi, lalu muat ulang halaman.")}</p>
            <button onClick={leave}>{t("Menu utama")}</button><button onClick={() => window.location.reload()}>{t("Muat ulang halaman")}</button></div>}>
            <Suspense fallback={<p className={styles.loading} role="status">{t("Memuat halaman…")}</p>}>{content}</Suspense>
        </ErrorBoundary>
    </div></div>;
}
function MainMenu() {
    const { lang: { translation: text } } = useContext(LangContext);
    return <div className={styles.menu}><h3>{text.title}</h3>
        <div className={styles.buttons} style={{ flexDirection: "column" }}>
            <Button label={text.play} onClick={() => { state.scene = "ChooseTheme"; }} />
            <Button label={text.tutorial} onClick={() => { state.scene = "Tutorial"; }} />
            <Button label={text.registration.savedSessions} onClick={() => { state.scene = "SavedSessions"; }} />
        </div><div className={styles.credits}><Button label={text.credits.button} onClick={() => { state.scene = "Credits"; }} /></div>
    </div>;
}
function Credits() {
    const { lang: { translation: text } } = useContext(LangContext);
    return <div className={[styles.menu, styles.creditscreen].join(" ")}><BackButton />
        <h3>{text.credits.founder}</h3><span>Depi Prihamdani</span>
        <h3>{text.credits.developer}</h3><span>Kronoxis</span>
        <h3>{text.credits.translator}</h3><span>Acesteels</span>
    </div>;
}
function ThemeMenu() {
    const { lang: { translation: text } } = useContext(LangContext);
    const { theme } = useStore();
    return <div className={styles.menu}><BackButton /><h3>{text.themes.choose}</h3>
        <div className={[styles.buttons, styles.theme].join(" ")}>{(["1", "2", "3", "4", "5"] as const).map(id =>
            <Button key={id} label={text.themes[id]} active={theme === id} onClick={() => { state.theme = id; }} />)}</div>
        <div className={styles.controls}><Button label={text.registration.continue} disabled={!theme} onClick={() => { state.scene = "Registration"; }} /></div>
    </div>;
}
function RegistrationScene() {
    const { theme } = useStore();
    return theme ? <Registration theme={theme} onBack={() => { state.scene = "ChooseTheme"; }} onComplete={bundle => { void resumeSession(bundle.session.id); }} /> : <ThemeMenu />;
}
function GameUI() {
    const t = useText();
    const view = useSession(), { sessionId } = useStore();
    const [quit, setQuit] = useState(false);
    const portrait = usePortrait(), graphics = useGraphics();
    useEffect(() => { if (portrait) { controller.pause(); recorder.interrupt(); } }, [portrait, view.session?.id]);
    const session = view.session, prompt = view.prompt;
    const promptSeat = prompt && session ? session.participantIds.indexOf(prompt.playerId) : 0;
    const result = session?.board.phase.kind === "finished" ? session.board.phase.result : null;
    function pauseQuit() { controller.pause(); recorder.interrupt(); setQuit(true); }
    function cancelQuit() { setQuit(false); if (!document.hidden && !portrait) controller.resume(); }
    return <div className={play.hud}>
        <div className={play.toolbar}>
            <button type="button" className={`${styles.button} ${play.pauseButton}`} onClick={pauseQuit} aria-label={t("Jeda atau keluar")} title={t("Jeda atau keluar")}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" aria-hidden="true" focusable="false">
                    <path d="M8 5v14M16 5v14" />
                </svg>
            </button>
            <ReviewButton busy={view.busy} />
        </div>
        {!session && !view.error && <div className={play.overlay}><p role="status">{t("Memuat sesi…")}</p></div>}
        {session && !prompt && !view.error && <>{([0, 1] as const).map(seat => <PlayerSide key={seat} seat={seat} />)}</>}
        {result && prompt && <div className={play.side}><p>{t("Hasil papan:")}{" "}{result.scores.join(" – ")} · {result.winner === "draw" ? t("Seri") : t("{name} menang", { name: view.participants?.[result.winner].name ?? "" })}</p><small>{t("Lengkapi kata yang belum direkam:")}{" "}{session?.completedItems.map(items => items.length).join(" / ")}{" "}{t("dari")}{" "}{session?.vocabulary.length}{" "}{t("per pemain")}</small></div>}
        {prompt && graphics.ready && !view.paused && !view.error && <RecordingPanel key={prompt.id} prompt={prompt} seat={promptSeat} name={view.participants?.[promptSeat]?.name ?? ""} />}
        {view.error && <div className={play.overlay}><div className={play.dialog}><p role="alert">{view.error}</p><div className={play.actions}><button onClick={() => { if (sessionId) void controller.open(sessionId); }}>{t("Muat ulang sesi")}</button><button onClick={leave}>{t("Menu utama")}</button></div></div></div>}
        {view.paused && !quit && !view.error && <div className={play.overlay}><div className={play.dialog}><h2>{portrait ? t("Putar perangkat ke lanskap") : t("Permainan dijeda")}</h2><p>{t("Rekaman yang terputus perlu diulang.")}</p><div className={play.actions}><button disabled={portrait || !graphics.ready || view.busy || !session} onClick={() => controller.resume()}>{t("Lanjutkan")}</button><button onClick={pauseQuit}>{t("Keluar")}</button></div></div></div>}
        {quit && <QuitDialog onCancel={cancelQuit} onConfirm={leave} />}
    </div>;
}
function ReviewButton({ busy }: { busy: boolean }) {
    const t = useText();
    const capture = useRecorder();
    return <button disabled={busy || capture.retrySave || ["preparing", "recording", "finalizing", "saving"].includes(capture.phase)} onClick={review}>{t("Rekaman")}</button>;
}
function PlayerSide({ seat }: { seat: Seat }) {
    const t = useText();
    const view = useSession(), session = view.session, graphics = useGraphics();
    if (!session) return null;
    const board = session.board, phase = board.phase, active = board.activePlayer === seat;
    return <div className={[play.side, seat === 1 ? play.sideTop : ""].join(" ")}>
        <p className={play.name}>{view.participants?.[seat].name}{" "}{t("· Pemain")}{" "}{seat + 1}</p>
        <small>{session.completedItems[seat].length}/{session.vocabulary.length}{" "}{t("kata direkam ·")}{" "}{board.stores[seat].length}{" "}{t("kerang di lumbung")}</small>
        <h2>{phase.kind === "finished" ? (phase.result.winner === "draw" ? t("Seri") : phase.result.winner === seat ? t("Menang") : t("Permainan berakhir")) : active ? t("Giliranmu") : t("Giliran lawan")}</h2>
        {active && (phase.kind === "select" || phase.kind === "selected") && <p>{phase.kind === "selected" ? t("Ketuk lubang terpilih lagi atau konfirmasi.") : t("Ketuk salah satu lubang berisi kerang di sisimu.")}</p>}
        {active && (phase.kind === "select" || phase.kind === "selected") && <details className={play.pitControls}>
            <summary>{t("Pilih lubang dengan tombol")}</summary>
            <div role="group" aria-label={t("Lubang pemain {value1}", { value1: seat + 1 })}>
                {board.pits[seat].map((shells, pit) => <button key={pit} disabled={!graphics.ready || view.busy || view.paused || !canSelect(board, seat, pit)}
                    aria-label={t("Lubang {value1}, {value2} kerang", { value1: pit + 1, value2: shells.length })} aria-pressed={phase.kind === "selected" && phase.pit === pit}
                    onClick={() => void controller.select(seat, pit)}>{pit + 1} <small>({shells.length})</small></button>)}
            </div>
        </details>}
        {active && phase.kind === "selected" && <button disabled={view.busy || view.paused || !graphics.ready} onClick={() => void controller.dispatch({ type: "confirm", seat })}>{t("Konfirmasi")}{" "}{board.pits[seat][phase.pit].length}{" "}{t("kerang")}</button>}
    </div>;
}
function QuitDialog({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
    const t = useText();
    return <Dialog className={play.dialog} onDismiss={onCancel} aria-labelledby="quit-title">
        <h2 id="quit-title">{t("Keluar dari permainan?")}</h2><p>{t("Progres dan rekaman yang sudah tersimpan dapat dibuka melalui Sesi tersimpan. Rekaman yang belum berhasil disimpan perlu diulang.")}</p>
        <div className={play.actions}><button onClick={onCancel} autoFocus>{t("Lanjutkan permainan")}</button><button onClick={onConfirm}>{t("Simpan progres & keluar")}</button></div>
    </Dialog>;
}
function Button({ label, active, disabled, onClick }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void }) {
    return <button type="button" className={[styles.button, active ? styles.active : ""].join(" ")} disabled={disabled} aria-pressed={active === undefined ? undefined : active} onClick={onClick}>{label}</button>;
}
function BackButton() {
    const t = useText();
    const { lang: { translation: text } } = useContext(LangContext);
    return <button type="button" className={[styles.button, styles.back].join(" ")} onClick={leave} aria-label={t("Kembali")}>{text.back}</button>;
}
