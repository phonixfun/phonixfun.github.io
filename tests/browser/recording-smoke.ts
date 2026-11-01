// Standalone test page; never imported by the application. No microphone or production database.
import { browserMedia, RecordingService } from "../../src/recording/service";
import { LocalRepository } from "../../src/storage/repository";
import { SessionController } from "../../src/session/controller";
import { createSession } from "../../src/session/model";
import { parseVocabulary, THEME_IDS } from "../../src/session/vocabulary";
import { assertBoard } from "../../src/game/model";

const output = document.querySelector<HTMLPreElement>("#output")!;
const status = document.querySelector<HTMLParagraphElement>("#status")!;
const button = document.querySelector<HTMLButtonElement>("#run")!;
button.onclick = async () => {
    button.disabled = true; output.textContent = "";
    const repository = new LocalRepository("phonix-fun-synthetic-smoke");
    const results: unknown[] = [];
    try {
        for (const seconds of [3, 6]) {
            const audioContext = new AudioContext();
            await audioContext.resume();
            const destination = audioContext.createMediaStreamDestination();
            const oscillator = audioContext.createOscillator();
            oscillator.frequency.value = 440; oscillator.connect(destination); oscillator.start();
            const bundle = createSession(parseVocabulary({ schemaVersion: 1, version: "smoke", themes: Object.fromEntries(THEME_IDS.map(id => [id, [{ id: "test", text: "Synthetic browser test", durationSeconds: seconds }]])) }), "1", [
                { name: "Synthetic A", schoolName: "Test", gradeLevel: "4" }, { name: "Synthetic B", schoolName: "Test", gradeLevel: "4" },
            ]);
            await repository.createSession(bundle);
            const controller = new SessionController(repository); await controller.open(bundle.session.id);
            await controller.select(0, 0); await controller.select(0, 0);
            const prompt = controller.getSnapshot().prompt!;
            let complete!: () => void, fail!: (error: Error) => void;
            const completion = new Promise<void>((resolve, reject) => { complete = resolve; fail = reject; });
            const timeout = setTimeout(() => fail(new Error("Capture/save timeout")), 15000);
            const recorder = new RecordingService(repository, async id => { await controller.recordingSaved(id); complete(); }, { ...browserMedia, getStream: async () => destination.stream });
            const unsubscribe = recorder.subscribe(() => {
                const state = recorder.getSnapshot(); status.textContent = `${seconds}s: ${state.phase} ${state.remaining} ${state.error ?? ""}`;
                if (state.phase === "error") fail(new Error(state.error ?? "Capture failed"));
            });
            try {
                await recorder.prepare(); recorder.start(prompt); await completion;
                const attempts = await repository.listRecordings(bundle.session.id, bundle.participants[0].id, "test");
                const blob = await repository.getRecordingBlob(attempts[0].id);
                if (!blob) throw new Error("No saved audio");
                const decoded = await audioContext.decodeAudioData(await blob.arrayBuffer());
                const audio = document.createElement("audio"); audio.muted = true; audio.controls = true; audio.src = URL.createObjectURL(blob); document.body.append(audio);
                await audio.play(); audio.pause(); URL.revokeObjectURL(audio.src); audio.remove();
                const session = controller.getSnapshot().session!; assertBoard(session.board);
                if (session.board.hand.length !== 7 || attempts.length !== 1 || session.completedItems[0].length !== 1) throw new Error("Recording did not release exactly one pickup");
                await repository.close();
                const restored = await repository.getSession(session.id);
                if (!restored || restored.session.revision !== session.revision) throw new Error("Reopen failed");
                results.push({ targetSeconds: seconds, elapsedMs: attempts[0].actualDurationMs, decodedSeconds: decoded.duration, bytes: blob.size, mime: blob.type,
                    playback: "passed", savedAttempts: attempts.length, pickupShells: session.board.hand.length, databaseReopen: "passed" });
                output.textContent = JSON.stringify(results, null, 2);
            } finally { clearTimeout(timeout); unsubscribe(); recorder.dispose(); oscillator.stop(); await audioContext.close(); controller.leave(); }
        }
        status.textContent = "PASS: real browser encoding, decoding, muted playback, IndexedDB reopen, and one game advancement for 3s and 6s.";
    } catch (error) { status.textContent = "FAIL: " + (error as Error).message; }
    finally { await repository.close(); button.disabled = false; }
};
