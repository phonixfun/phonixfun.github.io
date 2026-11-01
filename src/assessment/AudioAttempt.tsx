import { useText } from "../contexts/LangContext";
import { useEffect, useRef, useState } from "react";
import { repository } from "../storage/repository";
import { Participant, RecordingAttempt } from "../session/model";
import { downloadFile } from "../export/download";
import styles from "../styles/Assessment.module.css";

export function AudioAttempt({ attempt, index, player }: { attempt: RecordingAttempt; index: number; player: Participant }) {
    const t = useText();
    const [url, setUrl] = useState<string | null>(null), [error, setError] = useState(""), [loading, setLoading] = useState(false);
    const resource = useRef<string | null>(null), active = useRef(true), working = useRef(false), audio = useRef<HTMLAudioElement>(null);
    function release() { audio.current?.pause(); if (resource.current) { URL.revokeObjectURL(resource.current); resource.current = null; } setUrl(null); }
    useEffect(() => {
        active.current = true;
        const visibility = () => { if (document.hidden) audio.current?.pause(); };
        document.addEventListener("visibilitychange", visibility);
        return () => { active.current = false; document.removeEventListener("visibilitychange", visibility); if (resource.current) URL.revokeObjectURL(resource.current); resource.current = null; };
    }, []);
    async function load(download = false) {
        if (working.current) return;
        working.current = true; setLoading(true); setError("");
        try {
            if (download) {
                const { clipFile } = await import("../export/audio");
                const file = await clipFile(repository, attempt, player); if (active.current) downloadFile(file);
            } else {
                const blob = await repository.getRecordingBlob(attempt.id);
                if (!blob) throw new Error(t("Audio tidak tersedia."));
                if (!active.current) return;
                resource.current = URL.createObjectURL(blob); setUrl(resource.current);
            }
        } catch { if (active.current) setError(t("Audio tidak tersedia. Coba lagi.")); }
        finally { working.current = false; if (active.current) setLoading(false); }
    }
    return <div className={styles.attempt}>
        <span>#{index} · {(attempt.actualDurationMs / 1000).toFixed(1)}{" "}{t("dtk ·")}{" "}{attempt.status === "complete" ? t("Tersimpan") : attempt.status === "failed" ? t("Gagal — perlu direkam ulang") : t("Terputus — perlu direkam ulang")}</span>
        <time dateTime={attempt.startedAt}>{new Date(attempt.startedAt).toLocaleString("id-ID")}</time>
        {attempt.failureReason && <span>{attempt.failureReason}</span>}
        {attempt.blobId && <>
            {url && <audio ref={audio} controls preload="none" src={url} onError={() => setError(t("Audio tidak dapat diputar di peramban ini. Coba unduh file."))} onPlay={event => {
                document.querySelectorAll("audio").forEach(other => { if (other !== event.currentTarget) other.pause(); });
            }} aria-label={t("Rekaman {value1}: {value2}, {value3}", { value1: index, value2: attempt.text, value3: player.name })} />}
            <div className={styles.actions}>{url ? <button onClick={release}>{t("Tutup audio")}</button> : <button disabled={loading} onClick={() => void load()}>{loading ? t("Memuat…") : t("Putar / buka audio")}</button>}
                <button disabled={loading} onClick={() => void load(true)}>{t("Unduh rekaman")}</button></div>
        </>}
        {error && <span role="alert">{error}</span>}
    </div>;
}
