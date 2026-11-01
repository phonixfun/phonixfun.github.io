/** @jest-environment node */
import { beforeEach, afterEach, describe, expect, it, jest } from "@jest/globals";
import { IDBDatabase as FakeDatabase, IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { runInThisContext } from "vm";
import { Blob as NodeBlob } from "buffer";
import { createSession, SessionBundle } from "../session/model";
import { parseVocabulary, THEME_IDS } from "../session/vocabulary";
import { DATABASE_VERSION, LocalRepository, migrateDatabase, RecordingInput } from "./repository";

Object.defineProperty(globalThis, "structuredClone", { value: runInThisContext("structuredClone"), configurable: true });
Object.defineProperty(globalThis, "Blob", { value: NodeBlob, configurable: true });

let factory: IDBFactory;
let repository: LocalRepository;
let bundle: SessionBundle;
let ids = 0;
const makeBundle = () => createSession(parseVocabulary({ schemaVersion: 1, version: "fixture", themes: Object.fromEntries(THEME_IDS.map(id => [id, [{ id: "word", text: "Going", durationSeconds: 3 }]])) }), "1", [
    { name: "Same Name", schoolName: "School A", gradeLevel: "4A" }, { name: "Same Name", schoolName: "School B", gradeLevel: "5" },
], { id: () => `id-${++ids}` });
const audio = () => new Blob([new Uint8Array([1, 2, 3, 4])], { type: "audio/webm" });
const recording = (id = "attempt"): RecordingInput => ({ id, promptId: "prompt", startedAt: "2026-11-01T12:00:00.000Z", endedAt: "2026-11-01T12:00:03.000Z", actualDurationMs: 3000, status: "complete" });

beforeEach(async () => { factory = new IDBFactory(); repository = new LocalRepository("test", factory); bundle = makeBundle(); await repository.createSession(bundle); });
afterEach(async () => { jest.restoreAllMocks(); await repository.close(); });
async function prompt() { return repository.createPrompt({ id: "prompt", sessionId: bundle.session.id, playerId: bundle.participants[0].id, itemId: "word", operationId: "operation", context: "game" }); }
async function raw(): Promise<IDBDatabase> { return new Promise((resolve, reject) => { const req = factory.open("test"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); }); }

describe("local repository durability and isolation", () => {
    it("restores two same-name students and preserves earlier sessions after replay", async () => {
        const second = makeBundle();
        await repository.createSession(second);
        await repository.close();
        repository = new LocalRepository("test", factory);
        expect((await repository.getLastRegistration())?.session.id).toBe(second.session.id);
        expect(await repository.getSession(bundle.session.id)).toEqual(bundle);
        expect(await repository.listSessions()).toHaveLength(2);
    });
    it("commits audio, metadata, coverage and an idempotent completion outbox together", async () => {
        const selected = await repository.advance(bundle.session.id, bundle.session.revision, { type: "select", seat: 0, pit: 0 });
        const pending = await repository.advance(selected.id, selected.revision, { type: "confirm", seat: 0 });
        const input = { ...recording(), promptId: pending.currentPromptId! };
        const saved = await repository.saveRecording(input, audio());
        await repository.saveRecording(input, audio());
        expect(saved.playerId).toBe(bundle.participants[0].id);
        expect(saved.text).toBe("Going");
        expect(saved.requestedDurationSeconds).toBe(3);
        await repository.close(); repository = new LocalRepository("test", factory);
        expect(Array.from(new Uint8Array(await (await repository.getRecordingBlob(saved.id))!.arrayBuffer()))).toEqual([1, 2, 3, 4]);
        const restored = (await repository.getSession(bundle.session.id))!.session;
        expect(restored.completedItems).toEqual([["word"], []]);
        expect(await repository.pendingCompletions(restored.id)).toHaveLength(1);
        expect(await repository.listRecordings(restored.id, bundle.participants[1].id, "word")).toHaveLength(0);
        await expect(repository.advance(restored.id, 999, { type: "recording-saved", attemptId: saved.id })).rejects.toMatchObject({ code: "conflict" });
        const applied = await repository.advance(restored.id, restored.revision, { type: "recording-saved", attemptId: saved.id });
        expect(await repository.pendingCompletions(restored.id)).toHaveLength(0);
        expect((await repository.advance(restored.id, restored.revision, { type: "recording-saved", attemptId: saved.id })).revision).toBe(applied.revision);
    });
    it("rejects cross-session player/item associations and reused attempt IDs", async () => {
        await expect(repository.createPrompt({ id: "bad", sessionId: bundle.session.id, playerId: "someone-else", itemId: "word", operationId: "op", context: "game" })).rejects.toThrow();
        await expect(repository.createPrompt({ id: "bad", sessionId: bundle.session.id, playerId: bundle.participants[0].id, itemId: "wrong-item", operationId: "op", context: "game" })).rejects.toThrow();
        await prompt(); await repository.saveRecording(recording(), audio());
        await expect(repository.saveRecording({ ...recording(), startedAt: "2026-11-01T12:00:01.000Z" }, audio())).rejects.toMatchObject({ code: "conflict" });
    });
    it("does not count interrupted attempts or empty audio as completed coverage", async () => {
        await prompt();
        await repository.saveRecording({ ...recording(), status: "interrupted", actualDurationMs: 500 }, audio());
        expect((await repository.getSession(bundle.session.id))!.session.completedItems).toEqual([[], []]);
        expect(await repository.pendingCompletions(bundle.session.id)).toEqual([]);
        await expect(repository.saveRecording(recording("empty"), new Blob([], { type: "audio/webm" }))).rejects.toThrow();
        await repository.saveRecording(recording("retry"), audio());
        expect(await repository.listRecordings(bundle.session.id, bundle.participants[0].id, "word")).toHaveLength(2);
    });
    it("rolls back the audio and checkpoint if a later write fails", async () => {
        await prompt();
        const original = IDBObjectStore.prototype.put;
        jest.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
            if (this.name === "sessions") { const error = new Error("Full disk"); error.name = "QuotaExceededError"; throw error; }
            return original.call(this, value, key);
        });
        await expect(repository.saveRecording(recording(), audio())).rejects.toMatchObject({ code: "quota" });
        jest.restoreAllMocks();
        expect(await repository.listRecordings(bundle.session.id, bundle.participants[0].id, "word")).toEqual([]);
        expect(await repository.pendingCompletions(bundle.session.id)).toEqual([]);
        const db = await raw(); const tx = db.transaction("blobs");
        const blobs = await new Promise<number>(resolve => { const req = tx.objectStore("blobs").count(); req.onsuccess = () => resolve(req.result); });
        db.close(); expect(blobs).toBe(0);
        await repository.saveRecording(recording(), audio());
        expect(await repository.pendingCompletions(bundle.session.id)).toHaveLength(1);
    });
    it("keeps unset distinct from zero, persists edits, and requires evidence to finish grading", async () => {
        const { id } = bundle.session, player = bundle.participants[0].id;
        await repository.saveScore(id, player, "word", null);
        await expect(repository.finishAssessment(id, player)).rejects.toThrow();
        await repository.saveScore(id, player, "word", 0);
        await expect(repository.finishAssessment(id, player)).rejects.toThrow();
        await prompt(); await repository.saveRecording(recording(), audio());
        await repository.finishAssessment(id, player);
        await repository.close(); repository = new LocalRepository("test", factory);
        expect((await repository.listAssessments(id))[0].score).toBe(0);
        expect((await repository.getSession(id))!.session.assessments.map(a => a.status)).toEqual(["completed", "draft"]);
        await repository.saveScore(id, player, "word", 2);
        expect((await repository.getSession(id))!.session.assessments[0].status).toBe("draft");
        await expect(repository.saveScore(id, player, "word", 3 as 2)).rejects.toThrow();
    });
    it("reports missing blobs and refuses to certify missing evidence", async () => {
        await prompt(); await repository.saveRecording(recording(), audio());
        const db = await raw();
        await new Promise<void>(resolve => { const tx = db.transaction("blobs", "readwrite"); tx.objectStore("blobs").delete("attempt"); tx.oncomplete = () => resolve(); }); db.close();
        await expect(repository.getRecordingBlob("attempt")).rejects.toMatchObject({ code: "missing" });
        await expect(repository.saveRecording(recording(), audio())).rejects.toMatchObject({ code: "missing" });
        await repository.saveScore(bundle.session.id, bundle.participants[0].id, "word", 0);
        await expect(repository.finishAssessment(bundle.session.id, bundle.participants[0].id)).rejects.toThrow();
    });
    it("migrates a version-one roster without deleting the session", async () => {
        const name = "old-database";
        await new Promise<void>((resolve, reject) => {
            const req = factory.open(name, 1);
            req.onupgradeneeded = () => {
                req.result.createObjectStore("sessions", { keyPath: "id" }).createIndex("updatedAt", "updatedAt");
                req.result.createObjectStore("participants", { keyPath: "id" }).createIndex("sessionId", "sessionId");
                req.result.createObjectStore("settings", { keyPath: "key" });
                req.transaction!.objectStore("sessions").add(bundle.session);
                bundle.participants.forEach(p => req.transaction!.objectStore("participants").add(p));
            };
            req.onerror = () => reject(req.error);
            req.onsuccess = () => { req.result.close(); resolve(); };
        });
        const upgraded = new LocalRepository(name, factory);
        expect(await upgraded.getSession(bundle.session.id)).toEqual(bundle);
        await upgraded.saveScore(bundle.session.id, bundle.participants[0].id, "word", 1);
        await upgraded.close();
        expect(DATABASE_VERSION).toBe(3);
    });
    it("reports a newer database version without replacing its data", async () => {
        await new Promise<void>(resolve => { const req = factory.open("future", DATABASE_VERSION + 1); req.onsuccess = () => { req.result.close(); resolve(); }; });
        const newer = new LocalRepository("future", factory);
        await expect(newer.listSessions()).rejects.toMatchObject({ code: "version" });
    });
    it("upgrades a real Phase 1 session schema while preserving its roster, audio and zero grade", async () => {
        const legacy = JSON.parse(JSON.stringify(bundle.session));
        legacy.schemaVersion = 1; delete legacy.board.sequence;
        delete legacy.currentPromptId; delete legacy.repeatCursor; delete legacy.nextCoverageSeat;
        legacy.completedItems[0] = ["word"];
        await new Promise<void>((resolve, reject) => {
            const req = factory.open("phase-one", 2);
            req.onupgradeneeded = () => {
                migrateDatabase(req.result, 0);
                const tx = req.transaction!;
                tx.objectStore("sessions").add(legacy);
                bundle.participants.forEach(player => tx.objectStore("participants").add(player));
                tx.objectStore("settings").add({ key: "lastRegistration", value: legacy.id });
                tx.objectStore("blobs").add({ id: "old-audio", blob: audio() });
                tx.objectStore("recordings").add({ ...recording("old-attempt"), sessionId: legacy.id, playerId: bundle.participants[0].id, itemId: "word", text: "Going", requestedDurationSeconds: 3, mimeType: "audio/webm", byteSize: 4, blobId: "old-audio" });
                tx.objectStore("assessments").add({ sessionId: legacy.id, playerId: bundle.participants[0].id, itemId: "word", score: 0, revision: 1, updatedAt: legacy.createdAt });
            };
            req.onsuccess = () => { req.result.close(); resolve(); }; req.onerror = () => reject(req.error);
        });
        const upgraded = new LocalRepository("phase-one", factory);
        const restored = await upgraded.getLastRegistration();
        expect(restored?.participants).toEqual(bundle.participants);
        expect(restored?.session).toMatchObject({ schemaVersion: 2, board: { sequence: 0 }, currentPromptId: null, repeatCursor: [0, 0], completedItems: [["word"], []] });
        expect((await upgraded.getRecordingBlob("old-attempt"))?.size).toBe(4);
        expect((await upgraded.listAssessments(legacy.id))[0].score).toBe(0);
        await upgraded.close();
    });
    it("reports unavailable storage and allows a retry when storage becomes available", async () => {
        await repository.close();
        jest.spyOn(factory, "open").mockImplementationOnce(() => { throw new DOMException("Storage denied", "SecurityError"); });
        await expect(repository.listSessions()).rejects.toMatchObject({ code: "unavailable" });
        expect(await repository.getSession(bundle.session.id)).toEqual(bundle);
    });
    it("preserves the previous grade if its checkpoint write fails", async () => {
        const player = bundle.participants[0].id;
        await repository.saveScore(bundle.session.id, player, "word", 1);
        const original = IDBObjectStore.prototype.put;
        jest.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
            if (this.name === "sessions") throw new DOMException("Full", "QuotaExceededError");
            return original.call(this, value, key);
        });
        await expect(repository.saveScore(bundle.session.id, player, "word", 2)).rejects.toMatchObject({ code: "quota" });
        jest.restoreAllMocks();
        expect((await repository.listAssessments(bundle.session.id))[0].score).toBe(1);
        await repository.saveScore(bundle.session.id, player, "word", 2);
        expect((await repository.listAssessments(bundle.session.id))[0].revision).toBe(2);
    });
    it("reports a blocked upgrade and retries after the older tab closes", async () => {
        const old = await new Promise<IDBDatabase>(resolve => {
            const req = factory.open("blocked", 1);
            req.onupgradeneeded = () => {
                req.result.createObjectStore("sessions", { keyPath: "id" }).createIndex("updatedAt", "updatedAt");
                req.result.createObjectStore("participants", { keyPath: "id" }).createIndex("sessionId", "sessionId");
                req.result.createObjectStore("settings", { keyPath: "key" });
            };
            req.onsuccess = () => resolve(req.result);
        });
        const upgraded = new LocalRepository("blocked", factory);
        await expect(upgraded.listSessions()).rejects.toMatchObject({ code: "blocked" });
        old.close();
        expect(await upgraded.listSessions()).toEqual([]);
        await upgraded.close();
    });
    it("rolls back a failed initial migration and can retry", async () => {
        jest.spyOn(FakeDatabase.prototype, "createObjectStore").mockImplementationOnce(() => { throw new DOMException("Disk error", "QuotaExceededError"); });
        const fresh = new LocalRepository("migration-failure", factory);
        await expect(fresh.listSessions()).rejects.toMatchObject({ code: "quota" });
        jest.restoreAllMocks();
        expect(await fresh.listSessions()).toEqual([]);
        await fresh.createSession(bundle);
        expect(await fresh.getSession(bundle.session.id)).toEqual(bundle);
        await fresh.close();
    });
});
