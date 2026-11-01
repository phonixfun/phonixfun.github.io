/** @jest-environment node */
import { beforeEach, afterEach, expect, it, jest } from "@jest/globals";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { runInThisContext } from "vm";
import { Blob as NodeBlob } from "buffer";
import { randomBytes } from "crypto";
import QRCode from "qrcode";
import jsQR from "jsqr";
import catalog from "../../public/data/words.json";
import { unzipSync, strFromU8, deflateSync, strToU8 } from "fflate";
import { LocalRepository, StorageError } from "../storage/repository";
import { assessmentFixture } from "../../tests/fixtures/assessment";
import { AssessmentSnapshot, createPlayerReport, reportTotal, validateReport } from "./report";
import { AssessmentController, gradeKey } from "./controller";
import { csvCell, csvFilename, reportCsv, safeName } from "../export/csv";
import { audioBundle, audioExtension, MAX_BUNDLE_BYTES } from "../export/audio";
import { decodeReport, encodeReport, MAX_DECODED_BYTES, MAX_QR_VERSION, receiverUrl } from "../export/qr";

Object.defineProperty(globalThis, "structuredClone", { value: runInThisContext("structuredClone"), configurable: true });
Object.defineProperty(globalThis, "Blob", { value: NodeBlob, configurable: true });
Object.defineProperty(globalThis, "File", { value: runInThisContext("File"), configurable: true });
let repository: LocalRepository, snapshot: AssessmentSnapshot;
beforeEach(async () => { repository = new LocalRepository("assessment-tests", new IDBFactory()); snapshot = await assessmentFixture(repository); });
afterEach(async () => { jest.restoreAllMocks(); await repository.close(); });
async function gradePlayer(seat = 0) {
    const player = snapshot.participants[seat];
    for (const [index, item] of snapshot.session.vocabulary.entries()) await repository.saveScore(snapshot.session.id, player.id, item.id, index % 3 as 0 | 1 | 2);
    await repository.finishAssessment(snapshot.session.id, player.id);
    return createPlayerReport(await repository.getAssessmentSnapshot(snapshot.session.id), player.id);
}
async function settle(controller: AssessmentController) {
    if (!Object.values(controller.getSnapshot().cells).some(c => c.state === "pending")) return;
    await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => { unsubscribe(); reject(new Error("Grade writes stalled")); }, 3000);
        const unsubscribe = controller.subscribe(() => {
            if (!Object.values(controller.getSnapshot().cells).some(c => c.state === "pending")) { clearTimeout(timer); unsubscribe(); resolve(); }
        });
    });
}
it("finalizes players independently, preserves explicit zero after reopen, and revises one report without changing the winner", async () => {
    const first = await gradePlayer();
    expect(first.items.map(i => i.score)).toEqual([0, 1]); expect(reportTotal(first)).toBe(1);
    const saved = await repository.getAssessmentSnapshot(snapshot.session.id);
    expect(saved.session.assessments.map(a => a.status)).toEqual(["completed", "draft"]);
    expect(() => createPlayerReport(saved, saved.participants[1].id)).toThrow();
    await gradePlayer(1);
    expect((await repository.getSession(snapshot.session.id))!.session.status).toBe("complete");
    await repository.saveScore(snapshot.session.id, first.player.id, first.items[0].id, 2);
    const revised = await repository.getAssessmentSnapshot(snapshot.session.id);
    expect(revised.session.status).toBe("assessment"); expect(revised.session.assessments.map(a => a.status)).toEqual(["draft", "completed"]);
    expect(revised.session.board).toEqual(snapshot.session.board);
    await repository.finishAssessment(snapshot.session.id, first.player.id);
    const updated = createPlayerReport(await repository.getAssessmentSnapshot(snapshot.session.id), first.player.id);
    expect(updated.reportRevision).toBeGreaterThan(first.reportRevision); expect(updated.items[0].score).toBe(2);
    expect(updated.assessedAt).toBeTruthy();
});
it("rejects stale grades/finalization, invalid scores, and ungraded exports", async () => {
    const id = snapshot.session.id, player = snapshot.participants[0].id;
    expect(() => createPlayerReport(snapshot, player)).toThrow();
    await repository.saveScore(id, player, "one", 0, 0);
    await expect(repository.saveScore(id, player, "one", 2, 0)).rejects.toMatchObject({ code: "conflict" });
    await expect(repository.finishAssessment(id, player, 0)).rejects.toMatchObject({ code: "conflict" });
    await expect(repository.finishAssessment(id, player)).rejects.toThrow();
    for (const score of [-1, 3, 1.5, NaN, "0"]) await expect(repository.saveScore(id, player, "one", score as 0)).rejects.toThrow();
    await repository.saveScore(id, player, "one", null, 1);
    expect((await repository.listAssessments(id))[0].score).toBeNull();
});
it("coalesces fast grade edits and waits for the last commit before allowing finalization", async () => {
    const controller = new AssessmentController(repository, snapshot.session.id); await controller.load();
    const player = snapshot.participants[0].id, key = gradeKey(player, "one"), original = repository.saveScore.bind(repository);
    let release!: () => void;
    jest.spyOn(repository, "saveScore").mockImplementationOnce(async (...args) => { await new Promise<void>(resolve => { release = resolve; }); return original(...args); });
    controller.edit(player, "one", 0); controller.edit(player, "one", 1); controller.edit(player, "one", 2);
    expect(controller.getSnapshot().cells[key]).toMatchObject({ score: 2, state: "pending" });
    await controller.finish(player); expect(controller.getSnapshot().data!.session.assessments[0].status).toBe("draft");
    release(); await settle(controller);
    expect(controller.getSnapshot().cells[key]).toMatchObject({ score: 2, state: "saved", revision: 2 });
    expect(repository.saveScore).toHaveBeenCalledTimes(2);
    controller.edit(player, "two", 0); await settle(controller); await controller.finish(player);
    const reopened = new AssessmentController(repository, snapshot.session.id); await reopened.load();
    expect(reopened.getSnapshot().cells[gradeKey(player, "two")].score).toBe(0);
    expect(reopened.getSnapshot().data!.session.assessments[0].status).toBe("completed");
});
it("retains failed edits for retry, protects cross-tab edits and ignores callbacks after disposal", async () => {
    const controller = new AssessmentController(repository, snapshot.session.id); await controller.load();
    const player = snapshot.participants[0].id, key = gradeKey(player, "one");
    jest.spyOn(repository, "saveScore").mockRejectedValueOnce(new StorageError("quota", "full"));
    controller.edit(player, "one", 0); await settle(controller);
    expect(controller.getSnapshot().cells[key]).toMatchObject({ score: 0, state: "error" }); expect(controller.hasUnsaved()).toBe(true);
    controller.edit(player, "one", 0); await settle(controller);
    await repository.saveScore(snapshot.session.id, player, "one", 1);
    controller.edit(player, "one", 2); await settle(controller);
    expect(controller.getSnapshot().cells[key]).toMatchObject({ state: "error", conflict: true });
    await controller.load(); expect(controller.getSnapshot().cells[key].score).toBe(1);
    const original = repository.saveScore.bind(repository); let release!: () => void;
    jest.spyOn(repository, "saveScore").mockImplementationOnce(async (...args) => { await new Promise<void>(resolve => { release = resolve; }); return original(...args); });
    controller.edit(player, "one", 2); controller.dispose(); const view = controller.getSnapshot(); release();
    await new Promise(resolve => setTimeout(resolve, 30)); expect(controller.getSnapshot()).toBe(view);
});
it("CSV uses the ten teacher-facing columns and retains Unicode, quoting, zero and formula safety", async () => {
    const report = await gradePlayer();
    report.items[0].attemptIds.push("retry-attempt");
    const csv = reportCsv(report);
    expect(csv).toBe('\uFEFF"session_date","assessed_at","player_name","school_name","grade_level","theme_id","vocabulary_version","instructed_text","attempt_count","score"\r\n' +
        `"${report.sessionDate}","${report.assessedAt}","QA Déwi 同名","Sekolah, Uji","4A","1","test-v1","Say ""hello"", Déwi\n你好","2","0"\r\n` +
        `"${report.sessionDate}","${report.assessedAt}","QA Déwi 同名","Sekolah, Uji","4A","1","test-v1","Going","1","1"\r\n`);
    expect(csvFilename(report)).not.toEqual(csvFilename({ ...report, player: snapshot.participants[1] }));
    for (const value of ["=SUM(1,2)", "\t=cmd", "  +1", "@SUM(A1)", "-2", "\rhello"]) expect(csvCell(value).startsWith('"\'')).toBe(true);
    expect(csvCell(0)).toBe('"0"'); expect(safeName("../CON")).not.toContain("/"); expect(safeName("CON")).toBe("pemain");
});
it("creates a player-only ZIP with playable WAV bytes, original metadata, and finalized CSV", async () => {
    await gradePlayer(); const fresh = await repository.getAssessmentSnapshot(snapshot.session.id), player = fresh.participants[0];
    const zip = await audioBundle(repository, fresh, player.id), files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    const names = Object.keys(files), manifestName = names.find(name => name.endsWith("manifest.json"))!;
    const manifest = JSON.parse(strFromU8(files[manifestName]));
    expect(manifest.player.name).toBe(player.name); expect(manifest.attempts).toHaveLength(2); expect(manifest.assignedItems[0].text).toBe(fresh.session.vocabulary[0].text);
    const folder = manifestName.slice(0, -"manifest.json".length);
    for (const attempt of manifest.attempts) { expect(attempt.playerId).toBe(player.id); expect(strFromU8(files[folder + attempt.file].slice(0, 4))).toBe("RIFF"); expect(attempt.blobId).toBeUndefined(); }
    const bundledCsv = names.find(name => name.endsWith(".csv"))!;
    expect(files[bundledCsv]).toEqual(strToU8(reportCsv(createPlayerReport(fresh, player.id))));
    expect(audioExtension("audio/mp4;codecs=mp4a.40.2")).toBe("m4a"); expect(audioExtension("audio/ogg;codecs=opus")).toBe("ogg");
    fresh.attempts[0].byteSize = MAX_BUNDLE_BYTES + 1;
    await expect(audioBundle(repository, fresh, player.id)).rejects.toThrow("128 MiB");
});
it("fails a ZIP export if evidence disappears instead of producing a misleading partial backup", async () => {
    jest.spyOn(repository, "getRecordingBlob").mockRejectedValueOnce(new StorageError("missing", "missing"));
    await expect(audioBundle(repository, snapshot, snapshot.participants[0].id)).rejects.toThrow();
});
it("QR carries the same self-contained report and CSV without source storage", async () => {
    const report = await gradePlayer(), token = encodeReport(report), decoded = decodeReport(token);
    expect(decoded).toEqual(report); expect(reportCsv(decoded)).toBe(reportCsv(report));
    const url = receiverUrl("https://example.org/phonix/?old=1", report);
    expect(new URL(url).search).toBe(""); expect(decodeReport(new URL(url).hash.slice("#score=".length))).toEqual(report);
    // eslint-disable-next-line no-script-url -- Untrusted URL validation fixture, never navigated.
    expect(() => receiverUrl("javascript:alert(1)", report)).toThrow();
    const invalid = { ...report, items: [{ ...report.items[0], score: 3 }] }; expect(() => validateReport(invalid)).toThrow();
    expect(() => validateReport({ ...report, player: { ...report.player, sessionId: "foreign" } })).toThrow();
    expect(() => validateReport({ ...report, items: [report.items[0], report.items[0]] })).toThrow();
});
it("rejects unsupported/malformed/oversized QR payloads and bounded decompression bombs", async () => {
    for (const token of ["2.abc", "1.?!", "1." + "a".repeat(2000), "1.e30"]) expect(() => decodeReport(token)).toThrow();
    const bomb = deflateSync(strToU8("x".repeat(MAX_DECODED_BYTES * 16)));
    const token = "1." + Buffer.from(bomb).toString("base64url");
    expect(() => decodeReport(token)).toThrow();
    const report = await gradePlayer(); report.items = Array.from({ length: 1000 }, (_, index) => ({ ...report.items[0], id: `item-${index}`, attemptIds: [`attempt-${index}`], text: "Sentence ".repeat(50) }));
    expect(() => encodeReport(report)).toThrow();
});
it("independently decodes QR pixels for every current 15-word theme with realistic attempt IDs", async () => {
    const base = await gradePlayer();
    for (const items of Object.values(catalog.themes)) {
        const report = { ...base, sessionId: randomBytes(16).toString("hex"), player: { ...base.player, id: randomBytes(16).toString("hex") },
            items: items.map((item, index) => ({ ...item, score: index % 3 as 0 | 1 | 2, attemptIds: [randomBytes(16).toString("hex")] })) };
        report.player.sessionId = report.sessionId;
        const url = receiverUrl("https://phonixfun.github.io/", report), code = QRCode.create(url, { errorCorrectionLevel: "M" });
        expect(code.version).toBeLessThanOrEqual(MAX_QR_VERSION);
        const scale = 4, size = (code.modules.size + 8) * scale, pixels = new Uint8ClampedArray(size * size * 4).fill(255);
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            const mx = Math.floor(x / scale) - 4, my = Math.floor(y / scale) - 4;
            if (mx >= 0 && my >= 0 && mx < code.modules.size && my < code.modules.size && code.modules.get(my, mx)) pixels.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3);
        }
        const decoded = jsQR(pixels, size, size, { inversionAttempts: "dontInvert" });
        expect(decoded?.data).toBe(url); expect(decodeReport(new URL(decoded!.data).hash.slice("#score=".length))).toEqual(report);
    }
});
it("deletes one selected session atomically and prevents stale dialogs and callbacks from reviving it", async () => {
    await gradePlayer(); const other = await assessmentFixture(repository);
    await expect(repository.deleteSession(snapshot.session.id, snapshot.session.revision)).rejects.toMatchObject({ code: "conflict" });
    const fresh = await repository.getAssessmentSnapshot(snapshot.session.id), original = IDBObjectStore.prototype.delete;
    jest.spyOn(IDBObjectStore.prototype, "delete").mockImplementation(function (this: IDBObjectStore, key: IDBValidKey | IDBKeyRange) { if (this.name === "sessions") throw new Error("disk failure"); return original.call(this, key); });
    await expect(repository.deleteSession(fresh.session.id, fresh.session.revision)).rejects.toThrow(); jest.restoreAllMocks();
    expect((await repository.getRecordingBlob(fresh.attempts[0].id))?.size).toBeGreaterThan(0);
    await repository.deleteSession(fresh.session.id, fresh.session.revision);
    expect(await repository.getSession(fresh.session.id)).toBeNull();
    await expect(repository.getRecordingBlob(fresh.attempts[0].id)).rejects.toMatchObject({ code: "missing" });
    await expect(repository.saveScore(fresh.session.id, fresh.participants[0].id, "one", 2)).rejects.toMatchObject({ code: "missing" });
    expect((await repository.listSessions()).map(b => b.session.id)).toEqual([other.session.id]);
    await repository.deleteSession(other.session.id, other.session.revision); expect(await repository.getLastRegistration()).toBeNull();
});
