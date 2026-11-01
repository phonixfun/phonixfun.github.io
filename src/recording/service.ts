import { text as t } from "../data/messages";
import { newId, Prompt, RecordingAttempt } from "../session/model";
import { LocalRepository, RecordingInput } from "../storage/repository";
import { localError } from "../session/controller";

export const MAX_OVERRUN_MS = 500;
export const FINALIZE_TIMEOUT_MS = 5000;
export const MAX_CLIP_BYTES = 2 * 1024 * 1024;
export const AUDIO_TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];
export type CapturePhase = "idle" | "preparing" | "ready" | "recording" | "finalizing" | "saving" | "error";
export interface CaptureState { phase: CapturePhase; remaining: number; error: string | null; retrySave: boolean; promptId: string | null }
export interface MediaEnvironment {
    getStream(): Promise<MediaStream>;
    supports(type: string): boolean;
    create(stream: MediaStream, options: MediaRecorderOptions): MediaRecorder;
    now(): number;
    date(): string;
    cancelExample(): void;
    validate(blob: Blob, seconds: number): Promise<void>;
}
export const browserMedia: MediaEnvironment = {
    getStream: () => {
        if (!globalThis.isSecureContext || !globalThis.navigator?.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("unsupported");
        return navigator.mediaDevices.getUserMedia({ audio: { channelCount: { ideal: 1 }, echoCancellation: true, noiseSuppression: true }, video: false });
    },
    supports: type => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type),
    create: (stream, options) => new MediaRecorder(stream, options),
    now: () => performance.now(), date: () => new Date().toISOString(),
    cancelExample: () => globalThis.speechSynthesis?.cancel(),
    validate: async (blob, seconds) => {
        const context = new AudioContext();
        let timeout: ReturnType<typeof setTimeout> | undefined;
        try {
            const audio = await Promise.race([context.decodeAudioData(await blob.arrayBuffer()), new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error("Decode timeout")), FINALIZE_TIMEOUT_MS); })]);
            if (!audio.length || audio.duration < seconds - 0.25 || audio.duration > seconds + 0.75) throw new Error("Incomplete audio");
        } finally { clearTimeout(timeout); await context.close(); }
    },
};
type Save = { input: RecordingInput; blob: Blob | null; generation: number; sessionId: string; issue: string | null };
type Capture = { recorder: MediaRecorder; prompt: Prompt; id: string; generation: number; chunks: Blob[]; bytes: number; startedAt: string; start: number;
    stopAt?: number; issue: string | null; failed: boolean; done: boolean; timer?: ReturnType<typeof setTimeout>; tick?: ReturnType<typeof setInterval>; watchdog?: ReturnType<typeof setTimeout> };
const idle = (): CaptureState => ({ phase: "idle", remaining: 0, error: null, retrySave: false, promptId: null });

/** One capture owner per device. Only immutable status goes to React; bytes/streams stay here. */
export class RecordingService {
    private state = idle();
    private listeners = new Set<() => void>();
    private generation = 0;
    private stream: MediaStream | null = null;
    private capture: Capture | null = null;
    private pending: Save | null = null;
    constructor(private readonly repository: Pick<LocalRepository, "saveRecording">, private readonly onSaved: (sessionId: string) => Promise<void>, private readonly media = browserMedia) {}
    getSnapshot = () => this.state;
    subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
    private publish(change: Partial<CaptureState>) { this.state = { ...this.state, ...change }; this.listeners.forEach(listener => listener()); }
    private closeTracks() { this.stream?.getTracks().forEach(track => { track.onended = null; track.onmute = null; track.stop(); }); this.stream = null; }
    private usable() { return !!this.stream?.getAudioTracks().some(track => track.readyState === "live" && !track.muted); }

    async prepare(): Promise<void> {
        if (["preparing", "recording", "finalizing", "saving"].includes(this.state.phase) || this.pending) return;
        const generation = ++this.generation;
        this.closeTracks(); this.publish({ ...idle(), phase: "preparing" });
        try {
            const stream = await this.media.getStream();
            if (generation !== this.generation) { stream.getTracks().forEach(track => track.stop()); return; }
            this.stream = stream;
            if (!this.usable()) throw new Error("No live audio track");
            stream.getAudioTracks().forEach(track => {
                track.onended = () => {
                    if (generation !== this.generation) return;
                    this.interrupt(t("Mikrofon terputus. Sambungkan kembali lalu rekam ulang."));
                    if (!this.capture) this.publish({ phase: "error", error: t("Mikrofon terputus. Aktifkan kembali mikrofon.") });
                };
                track.onmute = () => { if (generation === this.generation) this.interrupt(t("Mikrofon terjeda. Rekam ulang setelah mikrofon aktif.")); };
            });
            this.publish({ phase: "ready" });
        } catch (error) {
            if (generation !== this.generation) return;
            this.closeTracks();
            const name = (error as Error).name;
            this.publish({ phase: "error", error: (error as Error).message === "unsupported" ? t("Perekaman tidak tersedia. Buka melalui HTTPS di peramban yang mendukung mikrofon dan perekaman audio.") :
                name === "NotAllowedError" ? "Izin mikrofon ditolak. Izinkan mikrofon untuk situs ini, lalu coba lagi." : t("Mikrofon tidak tersedia. Periksa sambungan dan izin mikrofon, lalu coba lagi.") });
        }
    }
    start(prompt: Prompt): void {
        if (this.state.phase !== "ready" || this.capture || this.pending || prompt.status !== "pending") return;
        if (!this.usable()) { this.publish({ phase: "error", error: "Aktifkan kembali mikrofon sebelum merekam." }); return; }
        this.media.cancelExample();
        let recorder: MediaRecorder;
        try {
            const mimeType = AUDIO_TYPES.find(type => this.media.supports(type));
            try { recorder = this.media.create(this.stream!, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32000 }); }
            catch { recorder = this.media.create(this.stream!, {}); }
        } catch { this.publish({ phase: "error", error: t("Format rekaman tidak didukung. Coba peramban lain atau aktifkan kembali mikrofon.") }); return; }
        const capture: Capture = { recorder, prompt: { ...prompt }, id: newId(), generation: this.generation, chunks: [], bytes: 0,
            startedAt: this.media.date(), start: this.media.now(), issue: null, failed: false, done: false };
        this.capture = capture;
        recorder.ondataavailable = event => {
            if (capture.done || !event.data.size) return;
            capture.bytes += event.data.size;
            if (capture.bytes > MAX_CLIP_BYTES) { capture.failed = true; capture.issue = t("Rekaman terlalu besar. Coba lagi dengan peramban lain."); this.stop(capture); return; }
            capture.chunks.push(event.data);
        };
        recorder.onerror = () => { capture.failed = true; capture.issue = t("Perekaman gagal. Aktifkan kembali mikrofon lalu coba lagi."); this.stop(capture); };
        recorder.onstop = () => { void this.finish(capture); };
        this.publish({ phase: "recording", remaining: prompt.durationSeconds, error: null, retrySave: false, promptId: prompt.id });
        try {
            recorder.start();
            const deadline = capture.start + prompt.durationSeconds * 1000;
            capture.tick = setInterval(() => {
                if (capture.generation === this.generation && !capture.done) this.publish({ remaining: Math.max(0, Math.ceil((deadline - this.media.now()) / 1000)) });
            }, 100);
            capture.timer = setTimeout(() => this.stop(capture), Math.max(0, deadline - this.media.now()));
        } catch {
            capture.failed = true;
            capture.issue = t("Perekaman tidak dapat dimulai. Coba lagi.");
            capture.stopAt = this.media.now(); void this.finish(capture);
        }
    }
    private clearTimers(capture: Capture) { clearTimeout(capture.timer); clearInterval(capture.tick); clearTimeout(capture.watchdog); }
    private stop(capture: Capture): void {
        if (capture.done || capture.stopAt !== undefined) return;
        capture.stopAt = this.media.now(); this.clearTimers(capture);
        if (capture.generation === this.generation) this.publish({ phase: "finalizing", remaining: 0 });
        capture.watchdog = setTimeout(() => { capture.failed = true; capture.issue = t("Penyelesaian rekaman terlalu lama. Aktifkan kembali mikrofon dan rekam ulang."); if (capture.generation === this.generation) this.closeTracks(); void this.finish(capture); }, FINALIZE_TIMEOUT_MS);
        try { if (capture.recorder.state !== "inactive") capture.recorder.stop(); else void this.finish(capture); }
        catch { capture.failed = true; capture.issue = t("Rekaman tidak dapat diselesaikan. Rekam ulang."); void this.finish(capture); }
    }
    private async finish(capture: Capture): Promise<void> {
        if (capture.done) return;
        capture.done = true; this.clearTimers(capture);
        capture.recorder.ondataavailable = null; capture.recorder.onstop = null; capture.recorder.onerror = null;
        if (this.capture === capture) this.capture = null;
        if (capture.stopAt === undefined) capture.issue = t("Rekaman berhenti sebelum waktunya. Rekam ulang.");
        const actualDurationMs = Math.max(0, (capture.stopAt ?? this.media.now()) - capture.start);
        const target = capture.prompt.durationSeconds * 1000;
        if (actualDurationMs < target - 50 || actualDurationMs > target + MAX_OVERRUN_MS) capture.issue ??= t("Waktu rekaman terganggu. Biarkan halaman tetap terbuka dan rekam ulang.");
        const mimeType = capture.recorder.mimeType || capture.chunks.find(chunk => chunk.type)?.type || "";
        let blob: Blob | null = new Blob(capture.chunks, { type: mimeType });
        capture.chunks = [];
        if (!blob.size || !mimeType.startsWith("audio/") || capture.bytes > MAX_CLIP_BYTES) {
            if (!capture.issue) capture.failed = true;
            blob = null; capture.issue ??= t("Rekaman kosong atau formatnya tidak terbaca. Aktifkan kembali mikrofon lalu coba lagi.");
        }
        if (blob && !capture.issue) {
            try { await this.media.validate(blob, capture.prompt.durationSeconds); }
            catch { capture.failed = true; capture.issue = t("Audio tidak lengkap atau tidak dapat diputar. Aktifkan kembali mikrofon lalu rekam ulang."); }
        }
        const status: RecordingAttempt["status"] = capture.failed ? "failed" : capture.issue ? "interrupted" : "complete";
        const save: Save = { generation: capture.generation, sessionId: capture.prompt.sessionId, issue: capture.issue, blob,
            input: { id: capture.id, promptId: capture.prompt.id, startedAt: capture.startedAt,
                endedAt: new Date(Date.parse(capture.startedAt) + actualDurationMs).toISOString(), actualDurationMs, status, ...(capture.issue ? { failureReason: capture.issue } : {}) } };
        await this.save(save);
    }
    private async save(save: Save): Promise<void> {
        const current = () => save.generation === this.generation;
        if (current()) { this.pending = save; this.publish({ phase: "saving", retrySave: false }); }
        try {
            await this.repository.saveRecording(save.input, save.blob);
            if (!current()) return;
            this.pending = null;
            if (save.input.status === "complete") {
                await this.onSaved(save.sessionId);
                if (current()) this.publish({ ...idle(), phase: this.usable() ? "ready" : "idle" });
            } else this.publish({ phase: "error", error: save.issue, retrySave: false });
        } catch (error) { if (current()) this.publish({ phase: "error", error: localError(error), retrySave: true }); }
    }
    retrySave = async () => { if (this.pending && this.state.phase === "error") await this.save(this.pending); };
    interrupt = (message = t("Perekaman terjeda. Rekam ulang kata ini setelah melanjutkan.")) => {
        if (this.capture && !this.capture.done) { this.capture.issue = message; this.stop(this.capture); }
        this.closeTracks(); this.media.cancelExample();
        if (this.state.phase === "preparing") { ++this.generation; this.publish(idle()); }
        else if (this.state.phase === "ready") this.publish(idle());
    };
    dispose = () => {
        this.interrupt();
        ++this.generation;
        this.capture = null; this.pending = null;
        this.publish(idle());
    };
}
