import { useEffect, useRef, useState } from "react";
import { repository } from "../storage/repository";
import { createPlayerReport, PlayerReport } from "./report";
import { csvFilename, reportCsv } from "../export/csv";
import { canShareFile, downloadFile, shareFile } from "../export/download";
import styles from "../styles/Assessment.module.css";

export function ExportPanel({ sessionId, playerId, completed, disabled }: { sessionId: string; playerId: string; completed: boolean; disabled: boolean }) {
    const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState("");
    const [file, setFile] = useState<File | null>(null), [qr, setQr] = useState<{ image: string; url: string; report: PlayerReport } | null>(null);
    const mounted = useRef(false), working = useRef(false);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    async function prepare(kind: "csv" | "audio" | "qr") {
        if (working.current || disabled) return;
        working.current = true; setBusy(true); setError(""); setMessage("Menyiapkan ekspor…"); setFile(null); setQr(null);
        try {
            const snapshot = await repository.getAssessmentSnapshot(sessionId);
            if (kind === "audio") {
                const { audioBundle } = await import("../export/audio");
                const result = await audioBundle(repository, snapshot, playerId, (done, total) => { if (mounted.current) setMessage(`Menyiapkan audio ${done}/${total}…`); });
                if (mounted.current) { setFile(result); setMessage("Paket ZIP siap. Manifest mencatat setiap kata dan rekaman; CSV disertakan jika penilaian selesai."); }
            } else {
                const report = createPlayerReport(snapshot, playerId);
                if (kind === "csv") {
                    if (mounted.current) { setFile(new File([reportCsv(report)], csvFilename(report), { type: "text/csv;charset=utf-8" })); setMessage(`CSV nilai siap · revisi ${report.reportRevision}. File ini tidak berisi audio.`); }
                } else {
                    const { receiverUrl, renderQr } = await import("../export/qr");
                    const url = receiverUrl(process.env.REACT_APP_SCORE_RECEIVER_URL || window.location.href, report), result = await renderQr(url);
                    if (mounted.current) { setQr({ image: result.image, url, report }); setMessage(`QR nilai siap · revisi ${report.reportRevision}.`); }
                }
            }
        } catch (failure) { if (mounted.current) { setMessage(""); setError(failure instanceof Error ? failure.message : "Ekspor belum tersedia. Coba lagi."); } }
        finally { working.current = false; if (mounted.current) setBusy(false); }
    }
    return <div className={styles.exports}>
        <div className={styles.actions}>
            {completed && <><button disabled={disabled || busy} onClick={() => void prepare("csv")}>Ekspor CSV</button><button disabled={disabled || busy} onClick={() => void prepare("qr")}>Tampilkan QR nilai</button></>}
            <button disabled={disabled || busy} onClick={() => void prepare("audio")}>Ekspor paket audio ZIP</button>
        </div>
        {message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
        {file && !disabled && <div className={styles.actions}><button onClick={() => downloadFile(file)}>Unduh {file.name.endsWith(".zip") ? "ZIP" : "CSV"}</button>
            {canShareFile(file) && <button onClick={() => void shareFile(file).catch(failure => { if (failure?.name !== "AbortError") setError("Berbagi gagal. Gunakan Unduh untuk menyimpan file."); })}>Bagikan file</button>}</div>}
        {qr && !disabled && <QrDialog {...qr} onClose={() => setQr(null)} />}
    </div>;
}
function QrDialog({ image, url, report, onClose }: { image: string; url: string; report: PlayerReport; onClose: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => { dialog.current?.showModal(); }, []);
    const host = new URL(url).hostname;
    const local = host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "[::1]";
    return <dialog ref={dialog} className={styles.qrDialog} aria-labelledby="qr-title" onCancel={event => { event.preventDefault(); onClose(); }}>
        <button onClick={onClose} autoFocus>Tutup QR</button><h2 id="qr-title">Nilai {report.player.name}</h2>
        <p>Revisi {report.reportRevision} · Pindai untuk membuka nilai dan mengunduh CSV. Audio tidak disertakan.</p>
        {local && <p role="note">Pratinjau lokal: alamat ini hanya dapat dibuka di perangkat ini. Gunakan CSV/Bagikan file; QR antarperangkat tersedia setelah situs penerima dipublikasikan.</p>}
        <img className={styles.qr} src={image} alt={`QR laporan nilai ${report.player.name}, revisi ${report.reportRevision}`} />
        <p><a href={url} target="_blank" rel="noreferrer">Buka halaman penerima</a></p>
        <p className={styles.note}>QR memuat nama, sekolah, kelas, dan nilai pemain. Tampilkan kepada penerima yang dituju.</p>
    </dialog>;
}
