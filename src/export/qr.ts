import { text as t } from "../data/messages";
import { deflateSync, Inflate, strFromU8, strToU8 } from "fflate";
import { PlayerReport, validateReport } from "../assessment/report";

export const MAX_QR_URL_BYTES = 1800;
export const MAX_DECODED_BYTES = 65536;
export const MAX_QR_VERSION = 25;
export const SCORE_FRAGMENT = "#score=";
function pack(report: PlayerReport) {
    const p = report.player;
    return [1, report.reportRevision, report.sessionId, report.sessionDate, report.assessedAt, report.themeId, report.vocabularyVersion,
        [p.id, p.seat, p.name, p.schoolName, p.gradeLevel], report.items.map(i => [i.id, i.text, i.durationSeconds, i.score, i.attemptIds])];
}
function unpack(value: unknown): PlayerReport {
    if (!Array.isArray(value) || value.length !== 9 || !Array.isArray(value[7]) || value[7].length !== 5 || !Array.isArray(value[8])) throw new Error(t("Format QR tidak valid."));
    const [version, revision, sessionId, date, assessedAt, themeId, vocabularyVersion, p, rows] = value;
    return validateReport({ schemaVersion: version, reportRevision: revision, sessionId, sessionDate: date, assessedAt, themeId, vocabularyVersion,
        player: { id: p[0], sessionId, seat: p[1], name: p[2], schoolName: p[3], gradeLevel: p[4] },
        items: rows.map((row: unknown) => {
            if (!Array.isArray(row) || row.length !== 5) throw new Error(t("Baris QR tidak valid."));
            return { id: row[0], text: row[1], durationSeconds: row[2], score: row[3], attemptIds: row[4] };
        }) });
}
export function encodeReport(report: PlayerReport): string {
    const bytes = strToU8(JSON.stringify(pack(validateReport(report))));
    if (bytes.length > MAX_DECODED_BYTES) throw new Error(t("Laporan terlalu besar untuk QR. Gunakan CSV atau Bagikan file."));
    const compressed = deflateSync(bytes, { level: 9 });
    const token = btoa(Array.from(compressed, byte => String.fromCharCode(byte)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    if (token.length > MAX_QR_URL_BYTES) throw new Error(t("Laporan terlalu besar untuk QR. Gunakan CSV atau Bagikan file."));
    return "1." + token;
}
export function decodeReport(token: string): PlayerReport {
    if (token.length > MAX_QR_URL_BYTES || !/^1\.[A-Za-z0-9_-]+$/.test(token)) throw new Error(t("QR tidak valid, terlalu besar, atau versinya belum didukung."));
    const encoded = token.slice(2), binary = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    const chunks: Uint8Array[] = []; let size = 0;
    const inflater = new Inflate((chunk) => {
        size += chunk.length;
        if (size > MAX_DECODED_BYTES) throw new Error("Data QR yang dibuka terlalu besar.");
        chunks.push(chunk);
    });
    // Small input chunks bound expansion before the size check, including malicious compressed input.
    for (let offset = 0; offset < bytes.length; offset += 16) inflater.push(bytes.subarray(offset, offset + 16), offset + 16 >= bytes.length);
    const decoded = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { decoded.set(chunk, offset); offset += chunk.length; }
    return unpack(JSON.parse(strFromU8(decoded)));
}
export function receiverUrl(base: string, report: PlayerReport): string {
    const url = new URL(base);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error(t("Alamat penerima QR tidak valid."));
    url.search = ""; url.hash = SCORE_FRAGMENT + encodeReport(report);
    if (strToU8(url.href).length > MAX_QR_URL_BYTES) throw new Error(t("Laporan terlalu besar untuk QR. Gunakan CSV atau Bagikan file."));
    return url.href;
}
export async function renderQr(url: string): Promise<{ image: string; version: number; bytes: number }> {
    const QRCode = await import("qrcode");
    const code = QRCode.create(url, { errorCorrectionLevel: "M" });
    if (code.version > MAX_QR_VERSION) throw new Error(t("QR terlalu padat untuk dipindai dengan nyaman. Gunakan CSV atau Bagikan file."));
    return { image: await QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 4, scale: 5, color: { dark: "#000000", light: "#ffffff" } }), version: code.version, bytes: strToU8(url).length };
}
