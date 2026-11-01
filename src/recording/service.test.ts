/** @jest-environment node */
import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
import { Blob as NodeBlob } from "buffer";
import { Prompt, RecordingAttempt } from "../session/model";
import { RecordingInput, StorageError } from "../storage/repository";
import { FINALIZE_TIMEOUT_MS, MediaEnvironment, RecordingService } from "./service";

Object.defineProperty(globalThis, "Blob", { value: NodeBlob, configurable: true });
class FakeRecorder {
    state = "inactive";
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    onerror: (() => void) | null = null;
    automatic = true;
    bytes = 20;
    constructor(public mimeType: string) {}
    start = jest.fn(() => { this.state = "recording"; });
    stop = jest.fn(() => { this.state = "inactive"; if (this.automatic) void Promise.resolve().then(() => this.finish()); });
    finish() { this.ondataavailable?.({ data: new Blob([new Uint8Array(this.bytes)], { type: this.mimeType }) }); this.onstop?.(); }
}
const prompt: Prompt = { id: "prompt", sessionId: "session-a", playerId: "student-a", itemId: "going", text: "Going", durationSeconds: 3, context: "game", operationId: "op", status: "pending", createdAt: "2026-11-01T00:00:00.000Z" };
let clock: number, track: { readyState: string; muted: boolean; stop: ReturnType<typeof jest.fn>; onended: (() => void) | null; onmute: (() => void) | null };
let stream: MediaStream, media: MediaEnvironment, service: RecordingService, instances: FakeRecorder[];
let save = jest.fn(async (_input: RecordingInput, _blob: Blob | null) => ({} as RecordingAttempt));
let advanced = jest.fn(async (_sessionId: string) => undefined);
async function flush() { for (let i = 0; i < 12; i++) await Promise.resolve(); }
async function advance(ms: number) { clock += ms; jest.advanceTimersByTime(ms); await flush(); }
beforeEach(() => {
    jest.useFakeTimers(); clock = 0; instances = [];
    track = { readyState: "live", muted: false, stop: jest.fn(() => { track.readyState = "ended"; }), onended: null, onmute: null };
    stream = { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream;
    media = {
        getStream: jest.fn(async () => { track.readyState = "live"; return stream; }), supports: () => true,
        create: (_stream, options) => { const instance = new FakeRecorder(options.mimeType ?? "audio/mp4"); instances.push(instance); return instance as unknown as MediaRecorder; },
        now: () => clock, date: () => new Date(Date.UTC(2026, 10, 1) + clock).toISOString(), cancelExample: jest.fn(), validate: jest.fn(async () => undefined),
    };
    save = jest.fn(async (_input: RecordingInput, _blob: Blob | null) => ({} as RecordingAttempt));
    advanced = jest.fn(async (_id: string) => undefined);
    service = new RecordingService({ saveRecording: save }, advanced, media);
});
afterEach(async () => { service.dispose(); await flush(); jest.useRealTimers(); });

it("requires setup and an explicit Record click, counts down, saves final data, and advances once", async () => {
    service.start(prompt); expect(instances).toHaveLength(0);
    await service.prepare(); expect(service.getSnapshot().phase).toBe("ready"); expect(instances).toHaveLength(0);
    service.start(prompt); service.start(prompt); expect(instances).toHaveLength(1);
    await advance(1000); expect(service.getSnapshot().remaining).toBe(2); expect(save).not.toHaveBeenCalled();
    await advance(2000);
    expect(save).toHaveBeenCalledTimes(1); expect(advanced).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0]).toMatchObject({ promptId: prompt.id, status: "complete", actualDurationMs: 3000 });
    expect(save.mock.calls[0][1]?.size).toBe(20); expect(media.cancelExample).toHaveBeenCalled();
    instances[0].finish(); await flush(); expect(advanced).toHaveBeenCalledTimes(1);
});
it("uses item duration and the negotiated MIME type instead of assuming WebM", async () => {
    media.supports = type => type === "audio/mp4";
    await service.prepare(); service.start({ ...prompt, durationSeconds: 6 });
    await advance(3000); expect(save).not.toHaveBeenCalled();
    await advance(3000); expect(save.mock.calls[0][0].actualDurationMs).toBe(6000); expect(save.mock.calls[0][1]?.type).toBe("audio/mp4");
});
it("awaits the repository commit before notifying the game", async () => {
    let commit!: (value: RecordingAttempt) => void;
    save.mockImplementationOnce(() => new Promise(resolve => { commit = resolve; }));
    await service.prepare(); service.start(prompt); await advance(3000);
    expect(service.getSnapshot().phase).toBe("saving"); expect(advanced).not.toHaveBeenCalled();
    commit({} as RecordingAttempt); await flush(); expect(advanced).toHaveBeenCalledWith("session-a");
});
it("retains an unsaved clip for idempotent retry without recording again", async () => {
    save.mockRejectedValueOnce(new StorageError("quota", "Full"));
    await service.prepare(); service.start(prompt); await advance(3000);
    expect(service.getSnapshot().retrySave).toBe(true); expect(advanced).not.toHaveBeenCalled();
    service.start(prompt); expect(instances).toHaveLength(1);
    await service.retrySave(); expect(save.mock.calls[1]).toEqual(save.mock.calls[0]); expect(advanced).toHaveBeenCalledTimes(1);
});
it("retains interrupted evidence but never advances after backgrounding", async () => {
    await service.prepare(); service.start(prompt); await advance(700); service.interrupt(); await flush();
    expect(save.mock.calls[0][0]).toMatchObject({ status: "interrupted", actualDurationMs: 700, promptId: "prompt" });
    expect(advanced).not.toHaveBeenCalled(); expect(track.stop).toHaveBeenCalled();
    await service.prepare(); service.start(prompt); await advance(3000); expect(advanced).toHaveBeenCalledTimes(1);
});
it("rejects a delayed deadline, empty data, and undecodable or truncated audio", async () => {
    await service.prepare(); service.start(prompt); await advance(4000);
    expect(save.mock.calls[0][0].status).toBe("interrupted"); expect(advanced).not.toHaveBeenCalled();
    await service.prepare(); service.start(prompt); instances[1].bytes = 0; await advance(3000);
    expect(save.mock.calls[1][1]).toBeNull(); expect(advanced).not.toHaveBeenCalled();
    media.validate = async () => { throw new Error("Corrupt"); };
    await service.prepare(); service.start(prompt); await advance(3000);
    expect(save.mock.calls[2][0].status).toBe("failed"); expect(advanced).not.toHaveBeenCalled();
});
it("times out finalization and ignores later encoder events", async () => {
    await service.prepare(); service.start(prompt); instances[0].automatic = false;
    await advance(3000); expect(service.getSnapshot().phase).toBe("finalizing");
    await advance(FINALIZE_TIMEOUT_MS); expect(save.mock.calls[0][0].status).toBe("failed");
    instances[0].finish(); await flush(); expect(save).toHaveBeenCalledTimes(1); expect(advanced).not.toHaveBeenCalled();
});
it("closes a late permission stream after teardown and can retry denial", async () => {
    let allow!: (stream: MediaStream) => void;
    media.getStream = () => new Promise(resolve => { allow = resolve; });
    const preparing = service.prepare(); service.dispose(); allow(stream); await preparing;
    expect(track.stop).toHaveBeenCalled(); expect(service.getSnapshot().phase).toBe("idle");
    media.getStream = async () => { throw new DOMException("Denied", "NotAllowedError"); };
    await service.prepare(); expect(service.getSnapshot().error).toContain("ditolak"); expect(save).not.toHaveBeenCalled();
});
it("does not attribute a late save to a different session or revive a disposed UI", async () => {
    let commit!: (value: RecordingAttempt) => void;
    save.mockImplementationOnce(() => new Promise(resolve => { commit = resolve; }));
    await service.prepare(); service.start(prompt); await advance(3000); service.dispose();
    commit({} as RecordingAttempt); await flush();
    expect(advanced).not.toHaveBeenCalled(); expect(service.getSnapshot().phase).toBe("idle"); expect(save.mock.calls[0][0].promptId).toBe("prompt");
});
it("marks an in-progress quit as interrupted under the original prompt", async () => {
    await service.prepare(); service.start(prompt); await advance(1000); service.dispose(); await flush();
    expect(save.mock.calls[0][0]).toMatchObject({ promptId: "prompt", status: "interrupted" }); expect(advanced).not.toHaveBeenCalled();
});
it("keeps capture timestamps consistent when the wall clock changes during recording", async () => {
    await service.prepare(); service.start(prompt);
    media.date = () => "2000-01-01T00:00:00.000Z";
    await advance(3000);
    const saved = save.mock.calls[0][0];
    expect(saved.status).toBe("complete");
    expect(Date.parse(saved.endedAt) - Date.parse(saved.startedAt)).toBe(3000);
});
