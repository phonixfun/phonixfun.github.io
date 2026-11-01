import { useText } from "../contexts/LangContext";
import { Dialog } from "../components/Dialog";
import { useEffect, useRef, useState } from "react";
import { repository } from "../storage/repository";
import { createPlayerReport, PlayerReport } from "./report";
import { csvFilename, reportCsv } from "../export/csv";
import { canShareFile, downloadFile, shareFile } from "../export/download";
import styles from "../styles/Assessment.module.css";

export function ExportPanel({ sessionId, playerId, completed, disabled }: { sessionId: string; playerId: string; completed: boolean; disabled: boolean }) {
    const t = useText();
    const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState("");
    const [file, setFile] = useState<File | null>(null), [qr, setQr] = useState<{ image: string; url: string; report: PlayerReport } | null>(null);
    const mounted = useRef(false), working = useRef(false);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    async function prepare(kind: "csv" | "audio" | "qr") {
        if (working.current || disabled) return;
        working.current = true; setBusy(true); setError(""); setMessage(t("export.preparing")); setFile(null); setQr(null);
        try {
            const snapshot = await repository.getAssessmentSnapshot(sessionId);
            if (kind === "audio") {
                const { audioBundle } = await import("../export/audio");
                const result = await audioBundle(repository, snapshot, playerId, (done, total) => { if (mounted.current) setMessage(t("export.audioProgress", { completed: done, total: total })); });
                if (mounted.current) { setFile(result); setMessage(t("export.zipReady")); }
            } else {
                const report = createPlayerReport(snapshot, playerId);
                if (kind === "csv") {
                    if (mounted.current) { setFile(new File([reportCsv(report)], csvFilename(report), { type: "text/csv;charset=utf-8" })); setMessage(t("export.csvReady", { revision: report.reportRevision })); }
                } else {
                    const { receiverUrl, renderQr } = await import("../export/qr");
                    const url = receiverUrl(process.env.REACT_APP_SCORE_RECEIVER_URL || window.location.href, report), result = await renderQr(url);
                    if (mounted.current) { setQr({ image: result.image, url, report }); setMessage(t("qr.ready", { revision: report.reportRevision })); }
                }
            }
        } catch (failure) { if (mounted.current) { setMessage(""); setError(failure instanceof Error ? failure.message : t("errors.exportUnavailable")); } }
        finally { working.current = false; if (mounted.current) setBusy(false); }
    }
    return <div className={styles.exports}>
        <div className={styles.actions}>
            {completed && <><button disabled={disabled || busy} onClick={() => void prepare("csv")}>{t("export.csvButton")}</button><button disabled={disabled || busy} onClick={() => void prepare("qr")}>{t("qr.show")}</button></>}
            <button disabled={disabled || busy} onClick={() => void prepare("audio")}>{t("export.audioZip")}</button>
        </div>
        {message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
        {file && !disabled && <div className={styles.actions}><button onClick={() => downloadFile(file)}>{t("export.downloadFile", { format: file.name.endsWith(".zip") ? "ZIP" : "CSV" })}</button>
            {canShareFile(file) && <button onClick={() => void shareFile(file).catch(failure => { if (failure?.name !== "AbortError") setError(t("errors.shareFile")); })}>{t("export.shareFile")}</button>}</div>}
        {qr && !disabled && <QrDialog {...qr} onClose={() => setQr(null)} />}
    </div>;
}
function QrDialog({ image, url, report, onClose }: { image: string; url: string; report: PlayerReport; onClose: () => void }) {
    const t = useText();
    const host = new URL(url).hostname;
    const local = host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "[::1]";
    return <Dialog className={styles.qrDialog} aria-labelledby="qr-title" onDismiss={onClose}>
        <button onClick={onClose} autoFocus>{t("qr.close")}</button><h2 id="qr-title">{t("qr.title", { playerName: report.player.name })}</h2>
        <p>{t("qr.scanHint", { revision: report.reportRevision })}</p>
        {local && <p role="note">{t("qr.localPreview")}</p>}
        <img className={styles.qr} src={image} alt={t("qr.imageLabel", { playerName: report.player.name, revision: report.reportRevision })} />
        <p><a href={url} target="_blank" rel="noreferrer">{t("qr.openReceiver")}</a></p>
        <p className={styles.note}>{t("qr.privacyNotice")}</p>
    </Dialog>;
}
