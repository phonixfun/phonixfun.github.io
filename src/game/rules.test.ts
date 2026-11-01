import { describe, expect, it } from "@jest/globals";
import { assertBoard, BoardCheckpoint, createInitialBoard, Pair } from "./model";
import { canSelect, nextPlace, opposite, transitionBoard } from "./rules";
import { boardPositions, motionPoint } from "./presentation";

function fixture(pits: Pair<number[]>, stores: Pair<number> = [0, 0]): BoardCheckpoint {
    const board = createInitialBoard(), shells = board.pits.flat(2);
    board.pits = pits.map(side => side.map(count => shells.splice(0, count))) as BoardCheckpoint["pits"];
    board.stores = stores.map(count => shells.splice(0, count)) as BoardCheckpoint["stores"];
    board.stores[1].push(...shells);
    assertBoard(board); return board;
}
function tick(board: BoardCheckpoint): BoardCheckpoint {
    const phase = board.phase;
    if (phase.kind === "awaiting-recording" || phase.kind === "animating") return transitionBoard(board, { type: phase.kind === "animating" ? "animation-completed" : "recording-saved", operationId: phase.operationId });
    return board;
}
function play(board: BoardCheckpoint, pit: number): BoardCheckpoint {
    board = transitionBoard(board, { type: "select", seat: board.activePlayer, pit });
    board = transitionBoard(board, { type: "confirm", seat: board.activePlayer });
    for (let limit = 0; limit < 10000; limit++) {
        if (board.phase.kind === "select" || board.phase.kind === "finished") return board;
        board = tick(board);
    }
    throw new Error("Move did not settle");
}
describe("Congklak pure transitions", () => {
    it("selects without hover, rejects illegal pits, and keeps confirmation explicit", () => {
        const board = createInitialBoard();
        expect(canSelect(board, 0, 0)).toBe(true);
        expect(transitionBoard(board, { type: "select", seat: 1, pit: 0 })).toBe(board);
        expect(transitionBoard(board, { type: "select", seat: 0, pit: 7 })).toBe(board);
        expect(transitionBoard(board, { type: "confirm", seat: 0 })).toBe(board);
        const selected = transitionBoard(board, { type: "select", seat: 0, pit: 0 });
        expect(selected.phase).toEqual({ kind: "selected", pit: 0 });
        expect(transitionBoard(selected, { type: "confirm", seat: 0 }).phase.kind).toBe("awaiting-recording");
        expect(board.phase.kind).toBe("select"); // no mutation
    });
    it("sows through own store, skips the opponent's store, and maps opposite pits", () => {
        expect(nextPlace(0, { seat: 0, pit: 6 })).toEqual({ seat: 0, pit: 7 });
        expect(nextPlace(0, { seat: 1, pit: 6 })).toEqual({ seat: 0, pit: 0 });
        expect(opposite({ seat: 0, pit: 2 })).toEqual({ seat: 1, pit: 4 });
        const board = play(createInitialBoard(), 0);
        expect(board.pits[0].map(p => p.length)).toEqual([0, 8, 8, 8, 8, 8, 8]);
        expect(board.stores[0]).toHaveLength(1); expect(board.activePlayer).toBe(0);
    });
    it("captures opposite shells only and leaves the landing shell", () => {
        const board = play(fixture([[1, 0, 1, 0, 0, 0, 0], [1, 0, 0, 0, 0, 4, 0]]), 0);
        expect(board.pits[0][1]).toHaveLength(1); expect(board.pits[1][5]).toHaveLength(0);
        expect(board.stores[0]).toHaveLength(4); expect(board.activePlayer).toBe(1);
    });
    it("passes after an empty opposite pit or an empty opponent landing", () => {
        const emptyOpposite = play(fixture([[1, 0, 1, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]]), 0);
        expect(emptyOpposite.activePlayer).toBe(1); expect(emptyOpposite.stores[0]).toHaveLength(0);
        const opponent = play(fixture([[1, 0, 0, 0, 0, 0, 2], [0, 1, 0, 0, 0, 0, 0]]), 6);
        expect(opponent.activePlayer).toBe(1); expect(opponent.pits[1][0]).toHaveLength(1);
    });
    it("relays on both sides and does not finish during a pickup", () => {
        let board = fixture([[1, 3, 1, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]]);
        board = transitionBoard(transitionBoard(board, { type: "select", seat: 0, pit: 0 }), { type: "confirm", seat: 0 });
        board = tick(tick(tick(board)));
        expect(board.phase).toMatchObject({ kind: "awaiting-recording", next: { kind: "pickup", from: { seat: 0, pit: 1 } } });
        const picked = tick(board); expect(picked.hand).toHaveLength(4);
        let onlyPit = fixture([[7, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]]);
        onlyPit = transitionBoard(transitionBoard(onlyPit, { type: "select", seat: 0, pit: 0 }), { type: "confirm", seat: 0 });
        expect(tick(onlyPit).phase.kind).toBe("animating"); expect(tick(onlyPit).hand).toHaveLength(7);
        let opponent = fixture([[1, 0, 0, 0, 0, 0, 2], [3, 1, 0, 0, 0, 0, 0]]);
        opponent = transitionBoard(transitionBoard(opponent, { type: "select", seat: 0, pit: 6 }), { type: "confirm", seat: 0 });
        for (let i = 0; i < 5; i++) opponent = tick(opponent);
        expect(opponent.phase).toMatchObject({ kind: "awaiting-recording", next: { kind: "pickup", from: { seat: 1, pit: 0 } } });
        expect(tick(opponent).hand).toHaveLength(4);
    });
    it("sweeps sparse groups once and finishes empty boards, including a draw", () => {
        let board = transitionBoard(fixture([[0, 0, 0, 0, 0, 0, 0], [2, 0, 3, 0, 4, 0, 0]], [40, 49]), { type: "recover" });
        const groups: number[] = [];
        while (board.phase.kind === "animating") { groups.push(board.phase.transfer.from.pit); board = tick(board); }
        expect(groups).toEqual([0, 2, 4]); expect(board.phase).toEqual({ kind: "finished", result: { scores: [40, 58], winner: 1 } });
        const empty = fixture([[0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]], [49, 49]);
        expect(transitionBoard(empty, { type: "recover" }).phase).toEqual({ kind: "finished", result: { scores: [49, 49], winner: "draw" } });
    });
    it("ignores duplicate/stale operation events and never uses visual shell positions", () => {
        let board = transitionBoard(transitionBoard(createInitialBoard(), { type: "select", seat: 0, pit: 0 }), { type: "confirm", seat: 0 });
        if (board.phase.kind !== "awaiting-recording") throw new Error();
        const event = { type: "recording-saved" as const, operationId: board.phase.operationId };
        board = transitionBoard(board, event);
        expect(transitionBoard(board, event)).toBe(board);
        const positions = boardPositions(board); positions.forEach(position => { position.y = 900; });
        expect(board.hand).toHaveLength(7); assertBoard(board);
    });
    it("conserves shells and is deterministic across complete seeded games", () => {
        for (let seed = 1; seed <= 8; seed++) {
            function run() {
                let board = createInitialBoard(seed % 2 as 0 | 1), random = seed;
                for (let moves = 0; moves < 1000 && board.phase.kind !== "finished"; moves++) {
                    random = (random * 1664525 + 1013904223) >>> 0;
                    const pits = board.pits[board.activePlayer].map((p, i) => p.length ? i : -1).filter(i => i >= 0);
                    board = pits.length ? play(board, pits[random % pits.length]) : transitionBoard(board, { type: "recover" });
                    assertBoard(board);
                }
                expect(board.phase.kind).toBe("finished"); expect(board.stores.flat()).toHaveLength(98);
                return board;
            }
            expect(run()).toEqual(run());
        }
    });
    it("clamps presentation endpoints at any frame rate or oversized delta", () => {
        const from = { x: 1, y: 2, z: 3 }, to = { x: 4, y: 5, z: 6 }, target = { ...from };
        for (const hz of [15, 30, 60, 144]) {
            for (let t = 0; t < 1; t += 1 / hz) motionPoint(from, to, t, target);
            expect(motionPoint(from, to, 1, target)).toEqual(to);
        }
        expect(motionPoint(from, to, 50, target)).toEqual(to);
    });
});
