import { useText } from "../contexts/LangContext";
import { useEffect, useRef, useState } from "react";
import { Prompt } from "../session/model";
import { recorder, useRecorder } from "../recording/client";
import styles from "../styles/Play.module.css";

export function RecordingPanel({ prompt, name, seat }: { prompt: Prompt; name: string; seat: number }) {
    const t = useText();
    const capture = useRecorder();
    const [example, setExample] = useState(false);
    const utterance = useRef<SpeechSynthesisUtterance | null>(null);
    useEffect(() => () => {
        if (utterance.current) { utterance.current.onend = null; utterance.current.onerror = null; }
        globalThis.speechSynthesis?.cancel();
    }, [prompt.id]);
    const active = ["recording", "finalizing", "saving"].includes(capture.phase);
    function listen() {
        if (active || !globalThis.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") return;
        speechSynthesis.cancel();
        const speech = new SpeechSynthesisUtterance(prompt.text);
        speech.lang = "en-GB"; speech.onend = speech.onerror = () => setExample(false);
        utterance.current = speech; setExample(true); speechSynthesis.speak(speech);
    }
    return <section className={`${styles.recordPanel} ${seat === 1 ? styles.flip : ""}`} aria-label={t("recording.playerLabel", { playerName: name })}>
        <p className={styles.name}>{t("common.playerSeat", { playerName: name, playerNumber: seat + 1 })}</p>
        <h1>{prompt.text}</h1>
        <p>{t("recording.instructions", { seconds: prompt.durationSeconds })}</p>
        <div className={styles.countdown} role="timer" aria-live="off" aria-label={t("recording.remainingLabel")}>
            {capture.phase === "recording" ? t("recording.seconds", { seconds: capture.remaining }) : capture.phase === "preparing" ? t("recording.preparing") :
                capture.phase === "finalizing" ? t("recording.finalizing") : capture.phase === "saving" ? t("recording.saving") : ""}
        </div>
        <p className="sr-only" role="status">{capture.phase === "recording" ? t("recording.startedAnnouncement", { seconds: prompt.durationSeconds }) : capture.phase === "ready" ? t("recording.readyAnnouncement") : capture.phase === "saving" ? t("recording.saving") : capture.phase === "finalizing" ? t("recording.finalizing") : ""}</p>
        {capture.error && <p className={styles.error} role="alert">{capture.error}</p>}
        <div className={styles.actions}>
            {capture.retrySave ? <button onClick={() => void recorder.retrySave()}>{t("common.retrySave")}</button> :
                capture.phase === "ready" ? <button className={styles.primary} disabled={example} onClick={() => recorder.start(prompt)}>{t("recording.start")}</button> :
                !active && <button disabled={capture.phase === "preparing"} onClick={() => void recorder.prepare()}>{t("recording.enableMicrophone")}</button>}
            {typeof globalThis.speechSynthesis !== "undefined" && <button disabled={active || capture.phase === "preparing"} onClick={example ? () => { speechSynthesis.cancel(); setExample(false); } : listen}>{example ? t("recording.stopExample") : t("recording.listenExample")}</button>}
        </div>
    </section>;
}
