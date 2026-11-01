import { text as t } from "../data/messages";
import { Zip, ZipPassThrough, strToU8 } from "fflate";
import { AssessmentSnapshot, createPlayerReport } from "../assessment/report";
import { Participant, RecordingAttempt } from "../session/model";
import { LocalRepository } from "../storage/repository";
import { csvFilename, playerFolder, reportCsv, safeName } from "./csv";

export const MAX_BUNDLE_BYTES = 128 * 1024 * 1024;
export function audioExtension(mime: string): string {
    switch (mime.toLowerCase().split(";")[0].trim()) {
        case "audio/webm": return "webm";
        case "audio/mp4": case "audio/x-m4a": return "m4a";
        case "audio/ogg": return "ogg";
        case "audio/wav": case "audio/wave": case "audio/x-wav": return "wav";
        case "audio/mpeg": return "mp3";
        case "audio/aac": return "aac";
        default: return "bin";
    }
}
export const clipFilename = (attempt: RecordingAttempt) => `${safeName(attempt.text, "kata", 36)}_${safeName(attempt.itemId, "item", 30)}_${safeName(attempt.id, t("rekaman"), 120)}.${audioExtension(attempt.mimeType)}`;
export async function clipFile(repository: LocalRepository, attempt: RecordingAttempt, player: Participant): Promise<File> {
    const blob = await repository.getRecordingBlob(attempt.id);
    if (!blob) throw new Error(t("Rekaman ini tidak memiliki audio."));
    return new File([blob], `${safeName(player.name)}_p${player.seat + 1}_${clipFilename(attempt)}`, { type: blob.type });
}

/** Store encoded audio without recompressing it. Read one clip at a time and yield between files. */
export async function audioBundle(repository: LocalRepository, snapshot: AssessmentSnapshot, playerId: string, progress: (done: number, total: number) => void = () => undefined): Promise<File> {
    const { session } = snapshot, player = snapshot.participants.find(p => p.id === playerId);
    if (!player) throw new Error(t("Pemain tidak ditemukan."));
    const attempts = snapshot.attempts.filter(a => a.playerId === playerId);
    if (attempts.reduce((sum, a) => sum + a.byteSize, 0) > MAX_BUNDLE_BYTES) throw new Error(t("Paket audio melebihi 128 MiB. Unduh rekaman satu per satu."));
    const folder = playerFolder(player.name, player.seat, session.id, session.createdAt), chunks: Uint8Array[] = [];
    let failure: Error | null = null, finished = false;
    const zip = new Zip((error, chunk, final) => { if (error) failure = error; else chunks.push(chunk); if (final) finished = true; });
    function add(name: string, data: Uint8Array) {
        const entry = new ZipPassThrough(`${folder}/${name}`); zip.add(entry); entry.push(data, true);
        if (failure) throw failure;
    }
    const files = new Set<string>();
    const manifest = attempts.map(attempt => {
        // Prefix the ordinal as well as the stable ID so even unusual legacy IDs cannot collide after sanitizing.
        const file = attempt.blobId ? `${String(files.size + 1).padStart(3, "0")}_${clipFilename(attempt)}` : null;
        if (file) files.add(file);
        return { ...attempt, file, blobId: undefined };
    });
    for (let index = 0; index < attempts.length; index++) {
        const attempt = attempts[index], file = manifest[index].file;
        if (file) {
            const blob = await repository.getRecordingBlob(attempt.id);
            if (!blob) throw new Error(t("Audio hilang; paket dibatalkan agar tidak terlihat lengkap."));
            add(file, new Uint8Array(await blob.arrayBuffer()));
        }
        progress(index + 1, attempts.length);
        await new Promise(resolve => setTimeout(resolve, 0));
    }
    add("manifest.json", strToU8(JSON.stringify({ schemaVersion: 1, sessionId: session.id, sessionDate: session.createdAt, themeId: session.themeId,
        vocabularyVersion: session.vocabularyVersion, player, assignedItems: session.vocabulary, assessment: session.assessments[player.seat], attempts: manifest }, null, 2)));
    if (session.assessments[player.seat].status === "completed") {
        const report = createPlayerReport(snapshot, player.id); add(csvFilename(report), strToU8(reportCsv(report)));
    }
    zip.end(); if (failure) throw failure; if (!finished) throw new Error(t("Paket belum selesai."));
    return new File(chunks, `${folder}_r${session.assessments[player.seat].revision}.zip`, { type: "application/zip" });
}
