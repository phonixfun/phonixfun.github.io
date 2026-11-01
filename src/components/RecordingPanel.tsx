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
    return <section className={`${styles.recordPanel} ${seat === 1 ? styles.flip : ""}`} aria-label={t("Rekaman {value1}", { value1: name })}>
        <p className={styles.name}>{name}{" "}{t("· Pemain")}{" "}{seat + 1}</p>
        <h1>{prompt.text}</h1>
        <p>{t("Ucapkan kata atau kalimat ini setelah menekan Rekam. Waktu:")}{" "}{prompt.durationSeconds}{" "}{t("detik.")}</p>
        <div className={styles.countdown} role="timer" aria-live="off" aria-label={t("Sisa waktu rekaman")}>
            {capture.phase === "recording" ? t("{value1} detik", { value1: capture.remaining }) : capture.phase === "preparing" ? t("Menyiapkan mikrofon…") :
                capture.phase === "finalizing" ? t("Menyelesaikan rekaman…") : capture.phase === "saving" ? t("Menyimpan rekaman…") : ""}
        </div>
        <p className="sr-only" role="status">{capture.phase === "recording" ? t("Rekaman dimulai. Ucapkan teks selama {value1} detik.", { value1: prompt.durationSeconds }) : capture.phase === "ready" ? t("Mikrofon siap. Tekan Rekam ketika siap.") : capture.phase === "saving" ? t("Menyimpan rekaman…") : capture.phase === "finalizing" ? t("Menyelesaikan rekaman…") : ""}</p>
        {capture.error && <p className={styles.error} role="alert">{capture.error}</p>}
        <div className={styles.actions}>
            {capture.retrySave ? <button onClick={() => void recorder.retrySave()}>{t("Coba simpan lagi")}</button> :
                capture.phase === "ready" ? <button className={styles.primary} disabled={example} onClick={() => recorder.start(prompt)}>{t("● Rekam")}</button> :
                !active && <button disabled={capture.phase === "preparing"} onClick={() => void recorder.prepare()}>{t("Aktifkan mikrofon")}</button>}
            {typeof globalThis.speechSynthesis !== "undefined" && <button disabled={active || capture.phase === "preparing"} onClick={example ? () => { speechSynthesis.cancel(); setExample(false); } : listen}>{example ? t("Hentikan contoh") : t("Dengarkan contoh")}</button>}
        </div>
    </section>;
}
