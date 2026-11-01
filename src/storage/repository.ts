import { BoardInput } from "../game/rules";
import { SessionTransition, transitionSession } from "../session/transitions";
import { Assessment, assertBundle, assertScore, assertSession, Participant, participantSeat, Prompt, RecordingAttempt, RecordingSaved, Score, Session, SessionBundle, sessionItem } from "../session/model";
import { ValidationError } from "../session/vocabulary";
import { AssessmentSnapshot } from "../assessment/report";

export const DATABASE_NAME = "phonix-fun";
export const DATABASE_VERSION = 3;
export type StorageErrorCode = "unavailable" | "blocked" | "quota" | "version" | "missing" | "conflict" | "write";
export class StorageError extends Error {
    constructor(public readonly code: StorageErrorCode, message: string) { super(message); this.name = "StorageError"; }
}

function storageError(error: unknown): Error {
    if (error instanceof StorageError || error instanceof ValidationError) return error;
    const name = (error as { name?: string })?.name;
    if (name === "QuotaExceededError") return new StorageError("quota", "Device storage is full. Save or remove older sessions, then retry.");
    if (name === "VersionError") return new StorageError("version", "This device has data from a newer application version.");
    if (name === "SecurityError" || name === "InvalidStateError") return new StorageError("unavailable", "Local storage is unavailable in this browser.");
    return new StorageError("write", "The local operation did not complete. Retry without leaving this page.");
}

function request<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
}

/** Version 1 holds roster/session records; version 2 adds recording and assessment stores. */
export function migrateDatabase(db: IDBDatabase, oldVersion: number, transaction?: IDBTransaction): void {
    if (oldVersion < 1) {
        db.createObjectStore("sessions", { keyPath: "id" }).createIndex("updatedAt", "updatedAt");
        db.createObjectStore("participants", { keyPath: "id" }).createIndex("sessionId", "sessionId");
        db.createObjectStore("settings", { keyPath: "key" });
    }
    if (oldVersion < 2) {
        const prompts = db.createObjectStore("prompts", { keyPath: "id" });
        prompts.createIndex("sessionId", "sessionId");
        const recordings = db.createObjectStore("recordings", { keyPath: "id" });
        recordings.createIndex("sessionId", "sessionId");
        recordings.createIndex("playerItem", ["sessionId", "playerId", "itemId"]);
        recordings.createIndex("promptId", "promptId");
        db.createObjectStore("blobs", { keyPath: "id" });
        db.createObjectStore("assessments", { keyPath: ["sessionId", "playerId", "itemId"] }).createIndex("sessionId", "sessionId");
    }
    if (oldVersion < 3 && transaction) {
        const cursor = transaction.objectStore("sessions").openCursor();
        cursor.onsuccess = () => {
            const entry = cursor.result;
            if (!entry) return;
            const session = entry.value;
            if (session.schemaVersion === 1) {
                session.schemaVersion = 2;
                session.board.sequence = 0;
                session.currentPromptId = null;
                session.repeatCursor = [0, 0];
                session.nextCoverageSeat = 0;
                entry.update(session);
            }
            entry.continue();
        };
    }
}

export interface PromptInput { id: string; sessionId: string; playerId: string; itemId: string; operationId: string; context: "game" | "coverage" }
export interface RecordingInput {
    id: string;
    promptId: string;
    startedAt: string;
    endedAt: string;
    actualDurationMs: number;
    status: RecordingAttempt["status"];
    failureReason?: string;
}

/** All transaction callbacks await only IndexedDB requests, keeping transactions alive. */
export class LocalRepository {
    private opening?: Promise<IDBDatabase>;
    constructor(private readonly name = DATABASE_NAME, private readonly factory?: IDBFactory) {}

    private open(): Promise<IDBDatabase> {
        if (this.opening) return this.opening;
        const factory = this.factory ?? globalThis.indexedDB;
        if (!factory) return Promise.reject(new StorageError("unavailable", "IndexedDB is unavailable."));
        this.opening = new Promise<IDBDatabase>((resolve, reject) => {
            let settled = false;
            let migrationError: unknown;
            const req = factory.open(this.name, DATABASE_VERSION);
            req.onupgradeneeded = event => {
                try { migrateDatabase(req.result, event.oldVersion, req.transaction!); }
                catch (error) { migrationError = error; req.transaction?.abort(); }
            };
            req.onblocked = () => { settled = true; reject(new StorageError("blocked", "Close another open Phonix Fun tab, then retry.")); };
            req.onerror = () => { settled = true; reject(storageError(migrationError ?? req.error)); };
            req.onsuccess = () => {
                const db = req.result;
                if (settled) { db.close(); return; }
                db.onversionchange = () => { db.close(); this.opening = undefined; };
                resolve(db);
            };
        }).catch(error => { this.opening = undefined; throw storageError(error); });
        return this.opening;
    }

    /** Prepare local storage without loading another session's participants. */
    async initialize(): Promise<void> { await this.open(); }

    async close(): Promise<void> {
        const opening = this.opening;
        this.opening = undefined;
        if (opening) (await opening).close();
    }

    private async transaction<T>(stores: string[], mode: IDBTransactionMode, action: (tx: IDBTransaction) => Promise<T>): Promise<T> {
        const db = await this.open();
        let tx: IDBTransaction;
        try { tx = db.transaction(stores, mode); } catch (error) { throw storageError(error); }
        const done = new Promise<void>((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onabort = () => reject(tx.error ?? new Error("Transaction aborted."));
            tx.onerror = () => { /* The abort event determines whether the transaction committed. */ };
        });
        void done.catch(() => undefined);
        try {
            const value = await action(tx);
            await done;
            return value;
        } catch (error) {
            try { tx.abort(); } catch { /* It may already have aborted. */ }
            await done.catch(() => undefined);
            throw storageError(error);
        }
    }

    private async requireSession(tx: IDBTransaction, id: string): Promise<Session> {
        const session: Session | undefined = await request(tx.objectStore("sessions").get(id));
        if (!session) throw new StorageError("missing", "Session not found.");
        assertSession(session);
        return session;
    }

    async createSession(bundle: SessionBundle): Promise<void> {
        assertBundle(bundle);
        await this.transaction(["sessions", "participants", "settings"], "readwrite", async tx => {
            await request(tx.objectStore("sessions").add(bundle.session));
            for (const player of bundle.participants) await request(tx.objectStore("participants").add(player));
            await request(tx.objectStore("settings").put({ key: "lastRegistration", value: bundle.session.id }));
        });
    }

    async getSession(id: string): Promise<SessionBundle | null> {
        return this.transaction(["sessions", "participants"], "readonly", async tx => {
            const session: Session | undefined = await request(tx.objectStore("sessions").get(id));
            if (!session) return null;
            const players: Participant[] = await request(tx.objectStore("participants").index("sessionId").getAll(id));
            players.sort((a, b) => a.seat - b.seat);
            const bundle = { session, participants: players as SessionBundle["participants"] };
            assertBundle(bundle);
            return bundle;
        });
    }

    async getLastRegistration(): Promise<SessionBundle | null> {
        const id: string | undefined = await this.transaction(["settings"], "readonly", async tx =>
            (await request(tx.objectStore("settings").get("lastRegistration")))?.value);
        return id ? this.getSession(id) : null;
    }

    /** All grade/export metadata is read at one IndexedDB transaction boundary. Blobs stay lazy. */
    async getAssessmentSnapshot(id: string): Promise<AssessmentSnapshot> {
        return this.transaction(["sessions", "participants", "recordings", "assessments"], "readonly", async tx => {
            const session = await this.requireSession(tx, id);
            const participants: Participant[] = await request(tx.objectStore("participants").index("sessionId").getAll(id));
            participants.sort((a, b) => a.seat - b.seat);
            const bundle = { session, participants: participants as SessionBundle["participants"] }; assertBundle(bundle);
            const attempts: RecordingAttempt[] = await request(tx.objectStore("recordings").index("sessionId").getAll(id));
            attempts.sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id));
            const grades: Assessment[] = await request(tx.objectStore("assessments").index("sessionId").getAll(id));
            return { ...bundle, attempts, grades };
        });
    }

    /** Explicit user deletion, atomic across evidence, grades and roster; a stale dialog cannot delete newer work. */
    async deleteSession(id: string, expectedRevision: number): Promise<void> {
        await this.transaction(["sessions", "participants", "prompts", "recordings", "blobs", "assessments", "settings"], "readwrite", async tx => {
            const session = await this.requireSession(tx, id);
            if (session.revision !== expectedRevision) throw new StorageError("conflict", "Sesi berubah. Muat ulang sebelum menghapus.");
            const attempts: RecordingAttempt[] = await request(tx.objectStore("recordings").index("sessionId").getAll(id));
            for (const attempt of attempts) if (attempt.blobId) await request(tx.objectStore("blobs").delete(attempt.blobId));
            for (const name of ["participants", "prompts", "recordings", "assessments"]) {
                const store = tx.objectStore(name), keys = await request(store.index("sessionId").getAllKeys(id));
                for (const key of keys) await request(store.delete(key));
            }
            if ((await request(tx.objectStore("settings").get("lastRegistration")))?.value === id) await request(tx.objectStore("settings").delete("lastRegistration"));
            await request(tx.objectStore("sessions").delete(id));
        });
    }

    async listSessions(): Promise<SessionBundle[]> {
        return this.transaction(["sessions", "participants"], "readonly", async tx => {
            const sessions: Session[] = await request(tx.objectStore("sessions").getAll());
            const players: Participant[] = await request(tx.objectStore("participants").getAll());
            return sessions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(session => {
                const bundle = { session, participants: players.filter(p => p.sessionId === session.id).sort((a, b) => a.seat - b.seat) as SessionBundle["participants"] };
                assertBundle(bundle);
                return bundle;
            });
        });
    }

    async createPrompt(input: PromptInput): Promise<Prompt> {
        if (!input.id || !input.operationId || !["game", "coverage"].includes(input.context)) throw new ValidationError("Invalid prompt.");
        return this.transaction(["sessions", "prompts"], "readwrite", async tx => {
            const session = await this.requireSession(tx, input.sessionId);
            participantSeat(session, input.playerId);
            const item = sessionItem(session, input.itemId);
            const existing: Prompt | undefined = await request(tx.objectStore("prompts").get(input.id));
            if (existing) {
                if (Object.entries(input).some(([key, value]) => existing[key as keyof Prompt] !== value)) throw new StorageError("conflict", "Prompt ID already belongs to another operation.");
                return existing;
            }
            if (["complete", "abandoned"].includes(session.status)) throw new ValidationError("This session is closed.");
            const prompt: Prompt = { ...input, text: item.text, durationSeconds: item.durationSeconds, status: "pending", createdAt: new Date().toISOString() };
            await request(tx.objectStore("prompts").add(prompt));
            return prompt;
        });
    }

    async saveRecording(input: RecordingInput, blob: Blob | null): Promise<RecordingAttempt> {
        const start = Date.parse(input.startedAt), end = Date.parse(input.endedAt);
        if (!input.id || !Number.isFinite(start) || !Number.isFinite(end) || end < start || !Number.isFinite(input.actualDurationMs) || input.actualDurationMs < 0 ||
            !["complete", "interrupted", "failed"].includes(input.status)) throw new ValidationError("Invalid recording metadata.");
        if (input.failureReason !== undefined && (typeof input.failureReason !== "string" || input.failureReason.length > 300)) throw new ValidationError("Invalid recording failure reason.");
        if (blob && (!(blob instanceof Blob) || !blob.type.startsWith("audio/"))) throw new ValidationError("Recording must be audio.");
        if (input.status === "complete" && (!blob?.size || input.actualDurationMs <= 0)) throw new ValidationError("A complete attempt requires audio data.");
        return this.transaction(["sessions", "prompts", "recordings", "blobs"], "readwrite", async tx => {
            const prompt: Prompt | undefined = await request(tx.objectStore("prompts").get(input.promptId));
            if (!prompt) throw new StorageError("missing", "Prompt not found.");
            const session = await this.requireSession(tx, prompt.sessionId);
            const seat = participantSeat(session, prompt.playerId);
            const item = sessionItem(session, prompt.itemId);
            if (prompt.text !== item.text || prompt.durationSeconds !== item.durationSeconds) throw new ValidationError("Prompt snapshot does not match its session.");
            const existing: RecordingAttempt | undefined = await request(tx.objectStore("recordings").get(input.id));
            if (existing) {
                if (Object.entries(input).some(([key, value]) => existing[key as keyof RecordingAttempt] !== value) || existing.byteSize !== (blob?.size ?? 0) || existing.mimeType !== (blob?.type ?? "")) throw new StorageError("conflict", "Attempt ID is already in use.");
                if (existing.blobId && !await request(tx.objectStore("blobs").get(existing.blobId))) throw new StorageError("missing", "The saved audio file is missing.");
                return existing;
            }
            if (["complete", "abandoned"].includes(session.status) || prompt.status !== "pending") throw new StorageError("conflict", "This prompt no longer accepts attempts.");
            const attempt: RecordingAttempt = {
                ...input, sessionId: session.id, playerId: prompt.playerId, itemId: prompt.itemId, text: prompt.text,
                requestedDurationSeconds: prompt.durationSeconds, mimeType: blob?.type ?? "", byteSize: blob?.size ?? 0, blobId: blob?.size ? input.id : null,
            };
            if (attempt.blobId) await request(tx.objectStore("blobs").add({ id: attempt.blobId, blob }));
            await request(tx.objectStore("recordings").add(attempt));
            session.assessments[seat] = { status: "draft", revision: session.assessments[seat].revision + 1 };
            if (input.status === "complete") {
                if (!session.completedItems[seat].includes(prompt.itemId)) session.completedItems[seat].push(prompt.itemId);
                const event: RecordingSaved = { type: "recording-saved", sessionId: session.id, attemptId: attempt.id, promptId: prompt.id, playerId: prompt.playerId, itemId: prompt.itemId, operationId: prompt.operationId };
                session.pendingCompletions.push(event);
                prompt.status = "recorded";
                await request(tx.objectStore("prompts").put(prompt));
            }
            session.revision++;
            session.updatedAt = new Date().toISOString();
            await request(tx.objectStore("sessions").put(session));
            return attempt;
        });
    }

    /** The durable outbox survives a reload between recording commit and game notification. */
    async pendingCompletions(sessionId: string): Promise<RecordingSaved[]> {
        return this.transaction(["sessions"], "readonly", async tx => (await this.requireSession(tx, sessionId)).pendingCompletions);
    }

    async getPrompt(id: string): Promise<Prompt | null> {
        return this.transaction(["prompts"], "readonly", async tx => (await request(tx.objectStore("prompts").get(id))) ?? null);
    }

    /** Only this entry point changes a live game checkpoint, together with its next prompt. */
    async advance(sessionId: string, expectedRevision: number, action: BoardInput | { type: "recording-saved"; attemptId: string }): Promise<Session> {
        return this.transaction(["sessions", "prompts", "recordings"], "readwrite", async tx => {
            const session = await this.requireSession(tx, sessionId);
            let transition: SessionTransition;
            if (action.type === "recording-saved") {
                const attempt: RecordingAttempt | undefined = await request(tx.objectStore("recordings").get(action.attemptId));
                if (!attempt || attempt.sessionId !== sessionId || attempt.status !== "complete") throw new ValidationError("Completion belongs to another session or incomplete attempt.");
                const event = session.pendingCompletions.find(event => event.attemptId === action.attemptId);
                if (!event) return session;
                const prompt: Prompt | undefined = await request(tx.objectStore("prompts").get(event.promptId));
                if (!prompt) throw new StorageError("missing", "Completion prompt is missing.");
                transition = { type: "recording-saved", event, prompt };
            } else transition = action;
            if (session.revision !== expectedRevision) throw new StorageError("conflict", "Session changed; reload its checkpoint before retrying.");
            const result = transitionSession(session, transition, new Date().toISOString());
            if (result.session === session) return session;
            if (result.appliedPromptId) {
                const prompt: Prompt = await request(tx.objectStore("prompts").get(result.appliedPromptId));
                await request(tx.objectStore("prompts").put({ ...prompt, status: "applied" }));
            }
            if (result.prompt) await request(tx.objectStore("prompts").add(result.prompt));
            await request(tx.objectStore("sessions").put(result.session));
            return result.session;
        });
    }

    async listRecordings(sessionId: string, playerId: string, itemId: string): Promise<RecordingAttempt[]> {
        return this.transaction(["sessions", "recordings"], "readonly", async tx => {
            const session = await this.requireSession(tx, sessionId);
            participantSeat(session, playerId); sessionItem(session, itemId);
            const attempts: RecordingAttempt[] = await request(tx.objectStore("recordings").index("playerItem").getAll([sessionId, playerId, itemId]));
            return attempts.sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id));
        });
    }

    async listSessionRecordings(sessionId: string): Promise<RecordingAttempt[]> {
        return this.transaction(["sessions", "recordings"], "readonly", async tx => {
            await this.requireSession(tx, sessionId);
            const recordings: RecordingAttempt[] = await request(tx.objectStore("recordings").index("sessionId").getAll(sessionId));
            return recordings.sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id));
        });
    }

    async getRecordingBlob(attemptId: string): Promise<Blob | null> {
        return this.transaction(["recordings", "blobs"], "readonly", async tx => {
            const attempt: RecordingAttempt | undefined = await request(tx.objectStore("recordings").get(attemptId));
            if (!attempt) throw new StorageError("missing", "Recording not found.");
            if (!attempt.blobId) return null;
            const stored: { id: string; blob: Blob } | undefined = await request(tx.objectStore("blobs").get(attempt.blobId));
            if (!stored || stored.blob.size !== attempt.byteSize) throw new StorageError("missing", "The saved audio file is missing or incomplete.");
            return stored.blob;
        });
    }

    async saveScore(sessionId: string, playerId: string, itemId: string, score: Score, expectedRevision?: number): Promise<Assessment> {
        assertScore(score);
        return this.transaction(["sessions", "assessments"], "readwrite", async tx => {
            const session = await this.requireSession(tx, sessionId);
            const seat = participantSeat(session, playerId); sessionItem(session, itemId);
            const previous: Assessment | undefined = await request(tx.objectStore("assessments").get([sessionId, playerId, itemId]));
            if (expectedRevision !== undefined && expectedRevision !== (previous?.revision ?? 0)) throw new StorageError("conflict", "Nilai ini berubah di tab lain. Muat ulang sebelum mengedit.");
            const assessment: Assessment = { sessionId, playerId, itemId, score, revision: (previous?.revision ?? 0) + 1, updatedAt: new Date().toISOString() };
            session.assessments[seat] = { status: "draft", revision: session.assessments[seat].revision + 1 };
            if (session.status === "complete") session.status = "assessment";
            session.updatedAt = assessment.updatedAt;
            session.revision++;
            await request(tx.objectStore("assessments").put(assessment));
            await request(tx.objectStore("sessions").put(session));
            return assessment;
        });
    }

    async listAssessments(sessionId: string): Promise<Assessment[]> {
        return this.transaction(["sessions", "assessments"], "readonly", async tx => {
            await this.requireSession(tx, sessionId);
            return request(tx.objectStore("assessments").index("sessionId").getAll(sessionId));
        });
    }

    async finishAssessment(sessionId: string, playerId: string, expectedRevision?: number): Promise<Session> {
        return this.transaction(["sessions", "assessments", "recordings", "blobs"], "readwrite", async tx => {
            const session = await this.requireSession(tx, sessionId);
            const seat = participantSeat(session, playerId);
            if (expectedRevision !== undefined && expectedRevision !== session.assessments[seat].revision) throw new StorageError("conflict", "Penilaian berubah. Muat ulang sebelum menyelesaikan.");
            if (session.completedItems[seat].length !== session.vocabulary.length) throw new ValidationError("Semua kata pemain ini harus direkam terlebih dahulu.");
            if (session.assessments[seat].status === "completed") return session;
            for (const item of session.vocabulary) {
                const grade: Assessment | undefined = await request(tx.objectStore("assessments").get([sessionId, playerId, item.id]));
                if (!grade || grade.score === null) throw new ValidationError("Every assigned item needs a grade.");
                assertScore(grade.score);
                const recordings: RecordingAttempt[] = await request(tx.objectStore("recordings").index("playerItem").getAll([sessionId, playerId, item.id]));
                let hasAudio = false;
                for (const recording of recordings) {
                    if (recording.status === "complete" && recording.blobId) {
                        const stored = await request(tx.objectStore("blobs").get(recording.blobId));
                        if (stored?.blob?.size === recording.byteSize && recording.byteSize > 0) hasAudio = true;
                    }
                }
                if (!hasAudio) throw new ValidationError("Every assigned item needs a complete saved recording.");
            }
            session.assessments[seat].status = "completed";
            session.assessments[seat].revision++;
            session.revision++;
            session.updatedAt = new Date().toISOString();
            session.assessments[seat].completedAt = session.updatedAt;
            if (session.board.phase.kind === "finished" && session.assessments.every(a => a.status === "completed")) session.status = "complete";
            await request(tx.objectStore("sessions").put(session));
            return session;
        });
    }
}

export const repository = new LocalRepository();

export async function inspectStorage(): Promise<{ persistent: boolean; usage?: number; quota?: number }> {
    if (!globalThis.navigator?.storage) return { persistent: false };
    const storage = navigator.storage;
    const [persistent, estimate] = await Promise.all([storage.persisted?.() ?? false, storage.estimate?.() ?? {}]);
    return { persistent, ...estimate };
}

export async function requestPersistentStorage(): Promise<boolean> {
    try { return await globalThis.navigator?.storage?.persist?.() ?? false; }
    catch { return false; } // A refused request does not make IndexedDB writes invalid.
}
