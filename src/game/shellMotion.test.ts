import { expect, test } from "@jest/globals";
import { createInitialBoard, BoardCheckpoint } from "./model";
import { transitionBoard } from "./rules";
import { boardPositions, motionDuration, shellPosition } from "./presentation";
import { ShellMotion } from "./shellMotion";

function pickup() {
    let board = createInitialBoard();
    board = transitionBoard(board, { type: "select", seat: 0, pit: 0 });
    board = transitionBoard(board, { type: "confirm", seat: 0 });
    if (board.phase.kind !== "awaiting-recording") throw Error("Expected prompt");
    return transitionBoard(board, { type: "recording-saved", operationId: board.phase.operationId });
}
function createMotion(board: BoardCheckpoint) {
    return new ShellMotion([...board.pits.flat(2), ...board.stores.flat(), ...board.hand].sort());
}
function assertPositions(motion: ShellMotion, board: BoardCheckpoint) {
    for (const [id, point] of boardPositions(board)) {
        const i = motion.ids.indexOf(id) * 3;
        expect(motion.positions[i]).toBeCloseTo(point.x, 6);
        expect(motion.positions[i + 1]).toBeCloseTo(point.y, 6);
        expect(motion.positions[i + 2]).toBeCloseTo(point.z, 6);
    }
}
test.each([10, 30, 60, 120])("pickup timing and endpoint at %i fps; exactly one completion", fps => {
    const board = pickup(), motion = createMotion(board);
    if (board.phase.kind !== "animating") throw Error("Expected animation");
    motion.checkpoint(board);
    let completed: string | null = null, elapsed = 0;
    while (!completed && elapsed < 2) { elapsed += 1 / fps; completed = motion.advance(1 / fps); }
    expect(completed).toBe(board.phase.operationId);
    expect(elapsed).toBeGreaterThanOrEqual(motionDuration(board.phase.transfer) - 1e-6);
    expect(elapsed).toBeLessThanOrEqual(motionDuration(board.phase.transfer) + 1 / fps + 1e-6);
    assertPositions(motion, board);
    expect(motion.advance(1)).toBeNull();
    expect(motion.checkpoint({ ...board })).toBe(false);
    expect(motion.advance(1)).toBeNull();
});
test("idle/checkpoint updates do not move shells; pause and zero-delta resume preserve progress", () => {
    const board = pickup(), motion = createMotion(board);
    motion.checkpoint(board); motion.advance(.1);
    const paused = [...motion.positions];
    expect(motion.checkpoint({ ...board })).toBe(false);
    for (const delta of [0, -1, NaN, Infinity]) expect(motion.advance(delta)).toBeNull();
    expect([...motion.positions]).toEqual(paused);
    motion.advance(.1); expect([...motion.positions]).not.toEqual(paused);
});
test("new transfer restores committed placement, including drop source and released shell endpoint", () => {
    let board = pickup(); const motion = createMotion(board);
    motion.checkpoint(board); const operation = motion.advance(.5)!;
    board = transitionBoard(board, { type: "animation-completed", operationId: operation });
    expect(motion.checkpoint(board)).toBe(true);
    if (board.phase.kind !== "animating") throw Error("Expected drop");
    for (const [i, id] of board.phase.transfer.moving.entries()) {
        const from = shellPosition(board.phase.transfer.from, i, true), j = motion.ids.indexOf(id) * 3;
        expect(motion.positions[j + 1]).toBeCloseTo(from.y, 6);
    }
    expect(motion.advance(.5)).toBe(board.phase.operationId);
    assertPositions(motion, board);
});
test("remount and completed-to-idle checkpoints reconstruct all 98 shells", () => {
    const board = createInitialBoard(), motion = createMotion(board);
    motion.checkpoint(board); expect(motion.active).toBe(false); assertPositions(motion, board);
    expect(motion.advance(100)).toBeNull();
    const moving = pickup(), replacement = createMotion(moving);
    replacement.checkpoint(moving); replacement.advance(.5); assertPositions(replacement, moving);
    replacement.checkpoint(board); assertPositions(replacement, board); expect(replacement.active).toBe(false);
});
