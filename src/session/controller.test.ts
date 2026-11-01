/** @jest-environment node */
import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
import { IDBFactory } from "fake-indexeddb";
import { Blob as NodeBlob } from "buffer";
import { LocalRepository } from "../storage/repository";
import { createSession, Prompt, SessionBundle } from "./model";
import { SessionController } from "./controller";
import { parseVocabulary, THEME_IDS } from "./vocabulary";
import { missingItems, nextItem } from "./coverage";
import { assertBoard } from "../game/model";

Object.defineProperty(globalThis, "Blob", { value: NodeBlob, configurable: true });
let repository: LocalRepository, controller: SessionController, bundle: SessionBundle, ids = 0;
function create() {
    return createSession(parseVocabulary({ schemaVersion: 1, version: "fixture", themes: Object.fromEntries(THEME_IDS.map(id => [id, ["a", "b"].map(id => ({ id, text: "Word " + id, durationSeconds: 3 }))])) }), "1",
        [{ name: "Same", schoolName: "A", gradeLevel: "4A" }, { name: "Same", schoolName: "B", gradeLevel: "4B" }], { id: () => "id-" + ++ids });
}
async function record(prompt: Prompt, status: "complete" | "interrupted" = "complete") {
    return repository.saveRecording({ id: "attempt-" + ++ids, promptId: prompt.id, startedAt: "2026-11-01T00:00:00.000Z", endedAt: "2026-11-01T00:00:03.000Z", actualDurationMs: 3000, status }, new Blob(["audio-fixture"], { type: "audio/webm" }));
}
beforeEach(async () => { repository = new LocalRepository("controller", new IDBFactory()); controller = new SessionController(repository); bundle = create(); await repository.createSession(bundle); await controller.open(bundle.session.id); });
afterEach(async () => { controller.leave(); jest.restoreAllMocks(); await repository.close(); });

it("runs select → frozen prompt → committed recording → one logical pickup", async () => {
    await controller.select(0, 0); await controller.select(0, 0);
    const prompt = controller.getSnapshot().prompt!;
    expect(prompt).toMatchObject({ playerId: bundle.participants[0].id, itemId: "a", durationSeconds: 3 });
    expect(controller.getSnapshot().session!.board.hand).toHaveLength(0);
    await record(prompt); await controller.recordingSaved(bundle.session.id);
    const moved = controller.getSnapshot().session!;
    expect(moved.board.hand).toHaveLength(7); expect(moved.board.phase.kind).toBe("animating"); expect(moved.completedItems).toEqual([["a"], []]);
    await controller.recordingSaved(bundle.session.id);
    expect(controller.getSnapshot().session!.revision).toBe(moved.revision);
    assertBoard(moved.board);
});
it("recovers a committed recording after a crash before game notification", async () => {
    await controller.select(0, 0); await controller.select(0, 0); await record(controller.getSnapshot().prompt!);
    controller.leave(); const recovered = new SessionController(repository); await recovered.open(bundle.session.id);
    expect(recovered.getSnapshot().session!.pendingCompletions).toEqual([]);
    expect(recovered.getSnapshot().session!.board.hand).toHaveLength(7);
    expect(recovered.getSnapshot().prompt).toBeNull();
});
it("resumes a persisted animation from its committed logical boundary", async () => {
    await controller.select(0, 0); await controller.select(0, 0); await record(controller.getSnapshot().prompt!); await controller.recordingSaved(bundle.session.id);
    const previous = controller.getSnapshot().session!, phase = previous.board.phase;
    if (phase.kind !== "animating") throw new Error();
    controller.leave(); await controller.open(previous.id);
    const restored = controller.getSnapshot().session!;
    expect(restored.board.hand).toHaveLength(6); expect(restored.board.pits[0][1]).toHaveLength(8);
    await controller.dispatch({ type: "animation-completed", operationId: phase.operationId });
    expect(controller.getSnapshot().session!.revision).toBe(restored.revision);
});
it("pauses input and rejects old callbacks after another session opens", async () => {
    controller.pause(); await controller.select(0, 0); expect(controller.getSnapshot().session!.board.phase.kind).toBe("select");
    controller.resume(); await controller.select(0, 0); expect(controller.getSnapshot().session!.board.phase.kind).toBe("selected");
    const next = create(); await repository.createSession(next); await controller.open(next.session.id);
    await controller.recordingSaved(bundle.session.id); controller.animationCompleted(bundle.session.id, "old");
    expect(controller.getSnapshot().session!.id).toBe(next.session.id); expect(controller.getSnapshot().session!.board.phase.kind).toBe("select");
});
it("alternates missing-item coverage after an early board finish without changing the draw", async () => {
    const finished = create();
    finished.session.board.stores = [finished.session.board.pits[0].flat(), finished.session.board.pits[1].flat()];
    finished.session.board.pits = [Array.from({ length: 7 }, () => []), Array.from({ length: 7 }, () => [])];
    finished.session.board.phase = { kind: "finished", result: { scores: [49, 49], winner: "draw" } };
    await repository.createSession(finished); await controller.open(finished.session.id);
    const seen: string[] = [];
    await record(controller.getSnapshot().prompt!, "interrupted");
    await controller.open(finished.session.id); expect(controller.getSnapshot().session!.completedItems).toEqual([[], []]);
    for (let i = 0; i < 4; i++) {
        const prompt = controller.getSnapshot().prompt!; seen.push(prompt.playerId + ":" + prompt.itemId);
        await record(prompt); await controller.recordingSaved(finished.session.id);
        if (i === 1) { controller.leave(); await controller.open(finished.session.id); }
    }
    expect(seen).toEqual([finished.participants[0].id + ":a", finished.participants[1].id + ":a", finished.participants[0].id + ":b", finished.participants[1].id + ":b"]);
    const completed = controller.getSnapshot().session!;
    expect(completed.status).toBe("assessment"); expect(controller.getSnapshot().prompt).toBeNull();
    expect(completed.board.phase).toEqual(finished.session.board.phase); expect(completed.assessments.map(a => a.status)).toEqual(["draft", "draft"]);
    expect(await repository.listSessionRecordings(completed.id)).toHaveLength(5);
});
it("prioritizes missing items independently and safely repeats singleton vocabulary", () => {
    const session = bundle.session;
    session.completedItems[0] = ["a"];
    expect(nextItem(session, 0).id).toBe("b"); expect(nextItem(session, 1).id).toBe("a");
    session.completedItems[0] = ["a", "b"]; session.repeatCursor[0] = 9;
    expect(nextItem(session, 0).id).toBe("b"); expect(missingItems(session, 0)).toEqual([]);
    session.vocabulary = [session.vocabulary[0]]; session.completedItems[0] = ["a"];
    expect(nextItem(session, 0).id).toBe("a");
});
it("cannot apply another student's recording to the pending game operation", async () => {
    await controller.select(0, 0); await controller.select(0, 0);
    const foreign = await repository.createPrompt({ id: "foreign", sessionId: bundle.session.id, playerId: bundle.participants[1].id, itemId: "a", operationId: "wrong", context: "game" });
    const attempt = await record(foreign);
    const saved = (await repository.getSession(bundle.session.id))!.session;
    await expect(repository.advance(saved.id, saved.revision, { type: "recording-saved", attemptId: attempt.id })).rejects.toThrow();
    expect((await repository.getSession(saved.id))!.session.board.hand).toHaveLength(0);
});
it("persists an entire game and all 15 items for both players without inflating coverage", async () => {
    const full = create();
    full.session.vocabulary = Array.from({ length: 15 }, (_, i) => ({ id: "word-" + i, text: "Word " + i, durationSeconds: 3 }));
    await repository.createSession(full); await controller.open(full.session.id);
    for (let steps = 0; steps < 5000; steps++) {
        const view = controller.getSnapshot(), session = view.session!;
        if (view.error) throw new Error(view.error);
        if (session.status === "assessment") break;
        const phase = session.board.phase;
        if (view.prompt) { await record(view.prompt); await controller.recordingSaved(session.id); }
        else if (phase.kind === "animating") await controller.dispatch({ type: "animation-completed", operationId: phase.operationId });
        else if (phase.kind === "select") await controller.select(session.board.activePlayer, session.board.pits[session.board.activePlayer].findIndex(pit => pit.length > 0));
        else if (phase.kind === "selected") await controller.select(session.board.activePlayer, phase.pit);
        else throw new Error("Stalled session");
        assertBoard(controller.getSnapshot().session!.board);
    }
    const result = controller.getSnapshot().session!;
    expect(result.status).toBe("assessment"); expect(result.board.stores.flat()).toHaveLength(98);
    expect(result.completedItems.map(items => items.length)).toEqual([15, 15]);
    for (const player of full.participants) for (const item of full.session.vocabulary) {
        expect((await repository.listRecordings(result.id, player.id, item.id)).some(a => a.status === "complete")).toBe(true);
    }
}, 20000);
