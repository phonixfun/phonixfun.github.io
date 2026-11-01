import { text as t } from "../data/messages";
import { PlayerReport } from "../assessment/report";
/* eslint-disable no-control-regex -- CSV formula protection and portable filenames intentionally inspect control characters. */

/** Quote every cell; prefix formula-like text (including leading controls/whitespace) for spreadsheet safety. */
export function csvCell(value: string | number): string {
    let text = String(value);
    if (typeof value === "string" && (/^[\s\u0000-\u001f]*[=+@-]/u.test(text) || /^[\t\r\n]/u.test(text))) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
}
export function reportCsv(report: PlayerReport): string {
    const headers = ["session_date", "assessed_at", "player_name", "school_name", "grade_level", "theme_id", "vocabulary_version", "instructed_text", "attempt_count", "score"];
    const rows = report.items.map(item => [report.sessionDate, report.assessedAt,
        report.player.name, report.player.schoolName, report.player.gradeLevel, report.themeId, report.vocabularyVersion,
        item.text, item.attemptIds.length, item.score]);
    return "\uFEFF" + [headers, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
export function safeName(value: string, fallback = t("files.player"), max = 60): string {
    const clean = value.normalize("NFC").replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, "_").replace(/^[.\s]+|[.\s]+$/g, "");
    const limited = Array.from(clean).slice(0, max).join("");
    return !limited || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(limited) ? fallback : limited;
}
export const playerFolder = (name: string, seat: number, sessionId: string, date: string) => `${safeName(name)}_p${seat + 1}_${date.slice(0, 10)}_${safeName(sessionId, t("files.session"), 100)}`;
export const csvFilename = (report: PlayerReport) => `${playerFolder(report.player.name, report.player.seat, report.sessionId, report.sessionDate)}_r${report.reportRevision}.csv`;
