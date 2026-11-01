import { useContext, useEffect, useRef, useState } from "react";
import { LangContext } from "@contexts/LangContext";
import { state, useStore } from "@utils/useStore";
import { Registration } from "./Registration";
import { SavedSessions } from "../assessment/History";
import { controller, useSession } from "../session/client";
import { recorder, useRecorder } from "../recording/client";
import { RecordingPanel } from "./RecordingPanel";
import { SessionReview } from "./SessionReview";
import { Seat } from "../game/model";
import styles from "@styles/UI.module.css";
import play from "../styles/Play.module.css";

async function fullscreenLandscape() {
    try {
        if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.();
        if (window.screen.orientation && "lock" in window.screen.orientation) await (window.screen.orientation as ScreenOrientation & { lock: (mode: string) => Promise<void> }).lock("landscape");
    } catch { /* Browser activation/lock support varies; manual rotation remains available. */ }
}
function exitFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    window.screen.orientation?.unlock?.();
}
export async function resumeSession(id: string) {
    recorder.dispose();
    state.sessionId = id; state.scene = "Game";
    if (await controller.open(id) && state.scene === "Game") void fullscreenLandscape();
}
function leave() {
    recorder.dispose(); controller.leave(); state.scene = "MainMenu"; exitFullscreen();
}
function review() {
    recorder.dispose(); controller.pause(); state.scene = "Review"; exitFullscreen();
}

export function UI() {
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
        case "Tutorial": content = <div className={styles.menu}><BackButton /><h3>Cara bermain</h3><p>Daftarkan dua pemain. Pilih lubang, lalu rekam kata saat diminta.</p><p>Rekaman disimpan untuk ditinjau oleh guru.</p></div>; break;
        case "Game": content = <GameUI />; break;
        case "Review": content = sessionId ? <SessionReview id={sessionId} onBack={leave} onResume={() => void resumeSession(sessionId)} /> : <MainMenu />; break;
        default: content = <MainMenu />;
    }
    return <div className={styles.ui}><div className={[styles.blur, scene === "Game" ? styles.off : styles.strong].join(" ")}>{content}</div></div>;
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
    const view = useSession(), { sessionId } = useStore();
    const [quit, setQuit] = useState(false);
    const [portrait, setPortrait] = useState(window.innerHeight > window.innerWidth);
    useEffect(() => {
        const resize = () => setPortrait(window.innerHeight > window.innerWidth);
        window.addEventListener("resize", resize); window.screen.orientation?.addEventListener("change", resize);
        return () => { window.removeEventListener("resize", resize); window.screen.orientation?.removeEventListener("change", resize); };
    }, []);
    useEffect(() => { if (portrait) { controller.pause(); recorder.interrupt(); } }, [portrait, view.session?.id]);
    const session = view.session, prompt = view.prompt;
    const promptSeat = prompt && session ? session.participantIds.indexOf(prompt.playerId) : 0;
    const result = session?.board.phase.kind === "finished" ? session.board.phase.result : null;
    function pauseQuit() { controller.pause(); recorder.interrupt(); setQuit(true); }
    function cancelQuit() { setQuit(false); if (!document.hidden && !portrait) controller.resume(); }
    return <div className={play.hud}>
        <div className={play.toolbar}>
            <button type="button" className={`${styles.button} ${play.pauseButton}`} onClick={pauseQuit} aria-label="Jeda atau keluar" title="Jeda atau keluar">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" aria-hidden="true" focusable="false">
                    <path d="M8 5v14M16 5v14" />
                </svg>
            </button>
            <ReviewButton busy={view.busy} />
        </div>
        {!session && !view.error && <div className={play.overlay}><p role="status">Memuat sesi…</p></div>}
        {session && !prompt && !view.error && <>{([0, 1] as const).map(seat => <PlayerSide key={seat} seat={seat} />)}</>}
        {result && prompt && <div className={play.side}><p>Hasil papan: {result.scores.join(" – ")} · {result.winner === "draw" ? "Seri" : view.participants?.[result.winner].name + " menang"}</p><small>Lengkapi kata yang belum direkam: {session?.completedItems.map(items => items.length).join(" / ")} dari {session?.vocabulary.length} per pemain</small></div>}
        {prompt && !view.paused && !view.error && <RecordingPanel key={prompt.id} prompt={prompt} seat={promptSeat} name={view.participants?.[promptSeat]?.name ?? ""} />}
        {view.error && <div className={play.overlay}><div className={play.dialog}><p role="alert">{view.error}</p><div className={play.actions}><button onClick={() => { if (sessionId) void controller.open(sessionId); }}>Muat ulang sesi</button><button onClick={leave}>Menu utama</button></div></div></div>}
        {view.paused && !quit && !view.error && <div className={play.overlay}><div className={play.dialog}><h2>{portrait ? "Putar perangkat ke lanskap" : "Permainan dijeda"}</h2><p>Rekaman yang terputus perlu diulang.</p><div className={play.actions}><button disabled={portrait || view.busy || !session} onClick={() => controller.resume()}>Lanjutkan</button><button onClick={pauseQuit}>Keluar</button></div></div></div>}
        {quit && <QuitDialog onCancel={cancelQuit} onConfirm={leave} />}
    </div>;
}
function ReviewButton({ busy }: { busy: boolean }) {
    const capture = useRecorder();
    return <button disabled={busy || capture.retrySave || ["preparing", "recording", "finalizing", "saving"].includes(capture.phase)} onClick={review}>Rekaman</button>;
}
function PlayerSide({ seat }: { seat: Seat }) {
    const view = useSession(), session = view.session;
    if (!session) return null;
    const board = session.board, phase = board.phase, active = board.activePlayer === seat;
    return <div className={[play.side, seat === 1 ? play.sideTop : ""].join(" ")}>
        <p className={play.name}>{view.participants?.[seat].name} · Pemain {seat + 1}</p>
        <small>{session.completedItems[seat].length}/{session.vocabulary.length} kata direkam · {board.stores[seat].length} kerang di lumbung</small>
        <h2>{phase.kind === "finished" ? (phase.result.winner === "draw" ? "Seri" : phase.result.winner === seat ? "Menang" : "Permainan berakhir") : active ? "Giliranmu" : "Giliran lawan"}</h2>
        {active && (phase.kind === "select" || phase.kind === "selected") && <p>{phase.kind === "selected" ? "Ketuk lubang terpilih lagi atau konfirmasi." : "Ketuk salah satu lubang berisi kerang di sisimu."}</p>}
        {active && phase.kind === "selected" && <button disabled={view.busy || view.paused} onClick={() => void controller.dispatch({ type: "confirm", seat })}>Konfirmasi {board.pits[seat][phase.pit].length} kerang</button>}
    </div>;
}
function QuitDialog({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => { dialog.current?.showModal(); }, []);
    return <dialog ref={dialog} className={play.dialog} onCancel={event => { event.preventDefault(); onCancel(); }}>
        <h2>Keluar dari permainan?</h2><p>Progres dan rekaman yang sudah tersimpan dapat dibuka melalui Sesi tersimpan. Rekaman yang belum berhasil disimpan perlu diulang.</p>
        <div className={play.actions}><button onClick={onCancel} autoFocus>Lanjutkan permainan</button><button onClick={onConfirm}>Simpan progres & keluar</button></div>
    </dialog>;
}
function Button({ label, active, disabled, onClick }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void }) {
    return <button type="button" className={[styles.button, active ? styles.active : ""].join(" ")} disabled={disabled} onClick={onClick}>{label}</button>;
}
function BackButton() {
    const { lang: { translation: text } } = useContext(LangContext);
    return <button type="button" className={[styles.button, styles.back].join(" ")} onClick={leave} aria-label="Kembali">{text.back}</button>;
}
