import { useText } from "../contexts/LangContext";
import { lazy, Suspense, useEffect, useState } from "react";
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
        <ErrorBoundary key={scene} fallback={<div className={styles.loading}><p role="alert">{t("errors.pageLoad")}</p>
            <button onClick={leave}>{t("common.mainMenu")}</button><button onClick={() => window.location.reload()}>{t("common.reloadPage")}</button></div>}>
            <Suspense fallback={<p className={styles.loading} role="status">{t("loading.page")}</p>}>{content}</Suspense>
        </ErrorBoundary>
    </div></div>;
}
function MainMenu() {
    const t = useText();
    return <div className={styles.menu}><h3>{t("app.title")}</h3>
        <div className={styles.buttons} style={{ flexDirection: "column" }}>
            <Button label={t("menu.play")} onClick={() => { state.scene = "ChooseTheme"; }} />
            <Button label={t("menu.tutorial")} onClick={() => { state.scene = "Tutorial"; }} />
            <Button label={t("menu.history")} onClick={() => { state.scene = "SavedSessions"; }} />
        </div><div className={styles.credits}><Button label={t("menu.credits")} onClick={() => { state.scene = "Credits"; }} /></div>
    </div>;
}
function Credits() {
    const t = useText();
    return <div className={[styles.menu, styles.creditscreen].join(" ")}><BackButton />
        <h3>{t("credits.founder")}</h3><span>Depi Prihamdani</span>
        <h3>{t("credits.developer")}</h3><span>Kronoxis</span>
        <h3>{t("credits.translator")}</h3><span>Acesteels</span>
    </div>;
}
const themeLabels = { "1": "themes.one", "2": "themes.two", "3": "themes.three", "4": "themes.four", "5": "themes.five" } as const;
function ThemeMenu() {
    const t = useText();
    const { theme } = useStore();
    return <div className={styles.menu}><BackButton /><h3>{t("themes.title")}</h3>
        <div className={[styles.buttons, styles.theme].join(" ")}>{(["1", "2", "3", "4", "5"] as const).map(id =>
            <Button key={id} label={t(themeLabels[id])} active={theme === id} onClick={() => { state.theme = id; }} />)}</div>
        <div className={styles.controls}><Button label={t("registration.continue")} disabled={!theme} onClick={() => { state.scene = "Registration"; }} /></div>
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
            <button type="button" className={`${styles.button} ${play.pauseButton}`} onClick={pauseQuit} aria-label={t("game.pauseButton")} title={t("game.pauseButton")}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" aria-hidden="true" focusable="false">
                    <path d="M8 5v14M16 5v14" />
                </svg>
            </button>
            <ReviewButton busy={view.busy} />
        </div>
        {!session && !view.error && <div className={play.overlay}><p role="status">{t("loading.session")}</p></div>}
        {session && !prompt && !view.error && <>{([0, 1] as const).map(seat => <PlayerSide key={seat} seat={seat} />)}</>}
        {result && prompt && <div className={play.side}><p>{t("game.boardResult", { scores: result.scores.join(" – "), result: result.winner === "draw" ? t("game.draw") : t("game.winner", { name: view.participants?.[result.winner].name ?? "" }) })}</p><small>{t("game.coverageProgress", { counts: session?.completedItems.map(items => items.length).join(" / ") ?? "", total: session?.vocabulary.length ?? 0 })}</small></div>}
        {prompt && graphics.ready && !view.paused && !view.error && <RecordingPanel key={prompt.id} prompt={prompt} seat={promptSeat} name={view.participants?.[promptSeat]?.name ?? ""} />}
        {view.error && <div className={play.overlay}><div className={play.dialog}><p role="alert">{view.error}</p><div className={play.actions}><button onClick={() => { if (sessionId) void controller.open(sessionId); }}>{t("game.reloadSession")}</button><button onClick={leave}>{t("common.mainMenu")}</button></div></div></div>}
        {view.paused && !quit && !view.error && <div className={play.overlay}><div className={play.dialog}><h2>{portrait ? t("game.rotateDevice") : t("game.paused")}</h2><p>{t("game.interruptedNotice")}</p><div className={play.actions}><button disabled={portrait || !graphics.ready || view.busy || !session} onClick={() => controller.resume()}>{t("common.resume")}</button><button onClick={pauseQuit}>{t("common.exit")}</button></div></div></div>}
        {quit && <QuitDialog onCancel={cancelQuit} onConfirm={leave} />}
    </div>;
}
function ReviewButton({ busy }: { busy: boolean }) {
    const t = useText();
    const capture = useRecorder();
    return <button disabled={busy || capture.retrySave || ["preparing", "recording", "finalizing", "saving"].includes(capture.phase)} onClick={review}>{t("common.recordings")}</button>;
}
function PlayerSide({ seat }: { seat: Seat }) {
    const t = useText();
    const view = useSession(), session = view.session, graphics = useGraphics();
    if (!session) return null;
    const board = session.board, phase = board.phase, active = board.activePlayer === seat;
    return <div className={[play.side, seat === 1 ? play.sideTop : ""].join(" ")}>
        <p className={play.name}>{t("common.playerSeat", { playerName: view.participants?.[seat].name ?? "", playerNumber: seat + 1 })}</p>
        <small>{t("game.progress", { recorded: session.completedItems[seat].length, total: session.vocabulary.length, shells: board.stores[seat].length })}</small>
        <h2>{phase.kind === "finished" ? (phase.result.winner === "draw" ? t("game.draw") : phase.result.winner === seat ? t("game.won") : t("game.finished")) : active ? t("game.yourTurn") : t("game.opponentTurn")}</h2>
        {active && (phase.kind === "select" || phase.kind === "selected") && <p>{phase.kind === "selected" ? t("game.confirmHint") : t("game.selectHint")}</p>}
        {active && (phase.kind === "select" || phase.kind === "selected") && <details className={play.pitControls}>
            <summary>{t("game.keyboardPits")}</summary>
            <div role="group" aria-label={t("game.pitGroup", { playerNumber: seat + 1 })}>
                {board.pits[seat].map((shells, pit) => <button key={pit} disabled={!graphics.ready || view.busy || view.paused || !canSelect(board, seat, pit)}
                    aria-label={t("game.pitLabel", { pit: pit + 1, shells: shells.length })} aria-pressed={phase.kind === "selected" && phase.pit === pit}
                    onClick={() => void controller.select(seat, pit)}>{pit + 1} <small>({shells.length})</small></button>)}
            </div>
        </details>}
        {active && phase.kind === "selected" && <button disabled={view.busy || view.paused || !graphics.ready} onClick={() => void controller.dispatch({ type: "confirm", seat })}>{t("game.confirmMove", { shells: board.pits[seat][phase.pit].length })}</button>}
    </div>;
}
function QuitDialog({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
    const t = useText();
    return <Dialog className={play.dialog} onDismiss={onCancel} aria-labelledby="quit-title">
        <h2 id="quit-title">{t("game.quitTitle")}</h2><p>{t("game.quitNotice")}</p>
        <div className={play.actions}><button onClick={onCancel} autoFocus>{t("game.resume")}</button><button onClick={onConfirm}>{t("game.saveAndExit")}</button></div>
    </Dialog>;
}
function Button({ label, active, disabled, onClick }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void }) {
    return <button type="button" className={[styles.button, active ? styles.active : ""].join(" ")} disabled={disabled} aria-pressed={active === undefined ? undefined : active} onClick={onClick}>{label}</button>;
}
function BackButton() {
    const t = useText();
    return <button type="button" className={[styles.button, styles.back].join(" ")} onClick={leave} aria-label={t("common.back")}><span aria-hidden="true">←</span></button>;
}
