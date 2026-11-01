import { useDateTime, useText } from "../contexts/LangContext";
import { useEffect, useMemo, useState } from "react";
import { PlayerReport, reportTotal } from "./report";
import { decodeReport, SCORE_FRAGMENT } from "../export/qr";
import { csvFilename, reportCsv } from "../export/csv";
import { canShareFile, downloadFile, shareFile } from "../export/download";
import styles from "../styles/Assessment.module.css";

/** This entry does not import the game, repository or microphone service. No report data is sent to a server. */
export default function ScoreReceiver() {
    const t = useText(), dateTime = useDateTime();
    const [report, setReport] = useState<PlayerReport | null>(null), [error, setError] = useState("");
    useEffect(() => {
        const read = () => {
            setReport(null); setError("");
            try {
                if (!window.location.hash.startsWith(SCORE_FRAGMENT)) throw new Error();
                setReport(decodeReport(window.location.hash.slice(SCORE_FRAGMENT.length)));
            } catch { setError(t("errors.qrReport")); }
        };
        read(); window.addEventListener("hashchange", read); return () => window.removeEventListener("hashchange", read);
    }, [t]);
    const file = useMemo(() => report ? new File([reportCsv(report)], csvFilename(report), { type: "text/csv;charset=utf-8" }) : null, [report]);
    return <main className={styles.screen}>
        <h1>{t("receiver.title")}</h1>{error && <p role="alert">{error}</p>}
        {report && <><h2>{t("common.playerSeat", { playerName: report.player.name, playerNumber: report.player.seat + 1 })}</h2><p>{t("receiver.playerDetails", { schoolName: report.player.schoolName, gradeLevel: report.player.gradeLevel })}</p>
            <p>{t("receiver.sessionDetails", { theme: report.themeId, date: dateTime(report.sessionDate), revision: report.reportRevision })}</p>
            <p>{t("receiver.total", { score: reportTotal(report), maxScore: 2 * report.items.length })}</p>
            <p>{t("assessment.rubricSummary")}</p>
            {file && <div className={styles.actions}><button onClick={() => downloadFile(file)}>{t("export.downloadCsv")}</button>{canShareFile(file) && <button onClick={() => void shareFile(file).catch(failure => { if (failure?.name !== "AbortError") setError(t("errors.shareCsv")); })}>{t("export.shareCsv")}</button>}</div>}
            <p>{t("receiver.info")}</p>
            <div className={styles.tableScroll}><table className={styles.receiverTable}><caption>{t("assessment.caption", { playerName: report.player.name })}</caption><thead><tr><th scope="col">{t("assessment.wordColumn")}</th><th scope="col">{t("assessment.attemptCount")}</th><th scope="col">{t("assessment.scoreColumn")}</th></tr></thead><tbody>{report.items.map(item => <tr key={item.id}><th scope="row">{item.text}</th><td>{item.attemptIds.length}</td><td>{item.score}</td></tr>)}</tbody></table></div>
        </>}
    </main>;
}
