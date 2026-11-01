import { useEffect, useRef, useState } from "react";
import { Prompt } from "../session/model";
import { recorder, useRecorder } from "../recording/client";
import styles from "../styles/Play.module.css";

export function RecordingPanel({ prompt, name, seat }: { prompt: Prompt; name: string; seat: number }) {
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
    return <section className={`${styles.recordPanel} ${seat === 1 ? styles.flip : ""}`} aria-label={`Rekaman ${name}`}>
        <p className={styles.name}>{name} · Pemain {seat + 1}</p>
        <h1>{prompt.text}</h1>
        <p>Ucapkan kata atau kalimat ini setelah menekan Rekam. Waktu: {prompt.durationSeconds} detik.</p>
        <div className={styles.countdown} role="status" aria-live="polite">
            {capture.phase === "recording" ? `${capture.remaining} detik` : capture.phase === "preparing" ? "Menyiapkan mikrofon…" :
                capture.phase === "finalizing" ? "Menyelesaikan rekaman…" : capture.phase === "saving" ? "Menyimpan rekaman…" : ""}
        </div>
        {capture.error && <p className={styles.error} role="alert">{capture.error}</p>}
        <div className={styles.actions}>
            {capture.retrySave ? <button onClick={() => void recorder.retrySave()}>Coba simpan lagi</button> :
                capture.phase === "ready" ? <button className={styles.primary} disabled={example} onClick={() => recorder.start(prompt)}>● Rekam</button> :
                !active && <button disabled={capture.phase === "preparing"} onClick={() => void recorder.prepare()}>Aktifkan mikrofon</button>}
            {typeof globalThis.speechSynthesis !== "undefined" && <button disabled={active || capture.phase === "preparing"} onClick={example ? () => { speechSynthesis.cancel(); setExample(false); } : listen}>{example ? "Hentikan contoh" : "Dengarkan contoh"}</button>}
        </div>
    </section>;
}
