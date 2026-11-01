import { useEffect, useMemo, useState } from "react";
import { PlayerReport, reportTotal } from "./report";
import { decodeReport, SCORE_FRAGMENT } from "../export/qr";
import { csvFilename, reportCsv } from "../export/csv";
import { canShareFile, downloadFile, shareFile } from "../export/download";
import styles from "../styles/Assessment.module.css";

/** This entry does not import the game, repository or microphone service. No report data is sent to a server. */
export default function ScoreReceiver() {
    const [report, setReport] = useState<PlayerReport | null>(null), [error, setError] = useState("");
    useEffect(() => {
        const read = () => {
            setReport(null); setError("");
            try {
                if (!window.location.hash.startsWith(SCORE_FRAGMENT)) throw new Error();
                setReport(decodeReport(window.location.hash.slice(SCORE_FRAGMENT.length)));
            } catch { setError("Laporan QR tidak valid, terlalu besar, atau versinya belum didukung. Minta pengirim membagikan CSV."); }
        };
        read(); window.addEventListener("hashchange", read); return () => window.removeEventListener("hashchange", read);
    }, []);
    const file = useMemo(() => report ? new File([reportCsv(report)], csvFilename(report), { type: "text/csv;charset=utf-8" }) : null, [report]);
    return <main className={styles.screen}>
        <h1>Laporan nilai Phonix Fun</h1>{error && <p role="alert">{error}</p>}
        {report && <><h2>{report.player.name} · Pemain {report.player.seat + 1}</h2><p>{report.player.schoolName} · Kelas {report.player.gradeLevel}</p>
            <p>Tema {report.themeId} · Sesi {new Date(report.sessionDate).toLocaleString("id-ID")} · Revisi {report.reportRevision}</p>
            <p>Total: {reportTotal(report)}/{2 * report.items.length}</p>
            <p>0 = salah atau tidak ada respons · 1 = sebagian benar · 2 = benar.</p>
            {file && <div className={styles.actions}><button onClick={() => downloadFile(file)}>Unduh CSV</button>{canShareFile(file) && <button onClick={() => void shareFile(file).catch(failure => { if (failure?.name !== "AbortError") setError("Berbagi gagal. Gunakan Unduh CSV."); })}>Bagikan CSV</button>}</div>}
            <p>QR memuat nilai dan metadata, tanpa audio. Unduh CSV untuk menyimpan laporan di perangkat ini.</p>
            <div className={styles.tableScroll}><table className={styles.receiverTable}><caption>Nilai pelafalan {report.player.name}</caption><thead><tr><th scope="col">Kata / kalimat</th><th scope="col">Jumlah rekaman</th><th scope="col">Nilai</th></tr></thead><tbody>{report.items.map(item => <tr key={item.id}><th scope="row">{item.text}</th><td>{item.attemptIds.length}</td><td>{item.score}</td></tr>)}</tbody></table></div>
        </>}
    </main>;
}
