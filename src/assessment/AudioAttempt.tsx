import { useDateTime, useText } from "../contexts/LangContext";
import { useEffect, useRef, useState } from "react";
import { repository } from "../storage/repository";
import { Participant, RecordingAttempt } from "../session/model";
import { downloadFile } from "../export/download";
import styles from "../styles/Assessment.module.css";

export function AudioAttempt({ attempt, index, player }: { attempt: RecordingAttempt; index: number; player: Participant }) {
    const t = useText(), dateTime = useDateTime();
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
                if (!blob) throw new Error(t("errors.audioMissing"));
                if (!active.current) return;
                resource.current = URL.createObjectURL(blob); setUrl(resource.current);
            }
        } catch { if (active.current) setError(t("errors.audioRetry")); }
        finally { working.current = false; if (active.current) setLoading(false); }
    }
    return <div className={styles.attempt}>
        <span>{t("audio.summary", { attempt: index, seconds: (attempt.actualDurationMs / 1000).toFixed(1), status: attempt.status === "complete" ? t("common.saved") : attempt.status === "failed" ? t("recording.failed") : t("recording.interrupted") })}</span>
        <time dateTime={attempt.startedAt}>{dateTime(attempt.startedAt)}</time>
        {attempt.failureReason && <span>{attempt.failureReason}</span>}
        {attempt.blobId && <>
            {url && <audio ref={audio} controls preload="none" src={url} onError={() => setError(t("errors.audioPlayback"))} onPlay={event => {
                document.querySelectorAll("audio").forEach(other => { if (other !== event.currentTarget) other.pause(); });
            }} aria-label={t("audio.clipLabel", { attempt: index, word: attempt.text, playerName: player.name })} />}
            <div className={styles.actions}>{url ? <button onClick={release}>{t("audio.close")}</button> : <button disabled={loading} onClick={() => void load()}>{loading ? t("loading.generic") : t("audio.play")}</button>}
                <button disabled={loading} onClick={() => void load(true)}>{t("audio.download")}</button></div>
        </>}
        {error && <span role="alert">{error}</span>}
    </div>;
}
