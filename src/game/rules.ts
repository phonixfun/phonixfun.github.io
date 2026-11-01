import { assertBoard, BoardCheckpoint, Continuation, PIT_COUNT, Place, Seat, Transfer } from "./model";

export type BoardInput = { type: "select"; seat: Seat; pit: number } | { type: "confirm"; seat: Seat }
    | { type: "animation-completed"; operationId: string } | { type: "recover" };
export type BoardEvent = BoardInput | { type: "recording-saved"; operationId: string };
export const otherSeat = (seat: Seat): Seat => seat === 0 ? 1 : 0;
export const opposite = ({ seat, pit }: Place): Place => ({ seat: otherSeat(seat), pit: PIT_COUNT - 1 - pit });
export function nextPlace(player: Seat, from: Place): Place {
    const pit = from.pit + 1;
    return pit > PIT_COUNT || (pit === PIT_COUNT && from.seat !== player) ? { seat: otherSeat(from.seat), pit: 0 } : { seat: from.seat, pit };
}
export function canSelect(board: BoardCheckpoint, seat: Seat, pit: number): boolean {
    return (board.phase.kind === "select" || board.phase.kind === "selected") && seat === board.activePlayer && Number.isInteger(pit) && pit >= 0 && pit < PIT_COUNT && board.pits[seat][pit].length > 0;
}
const clone = (board: BoardCheckpoint): BoardCheckpoint => ({ ...board, pits: [board.pits[0].map(p => [...p]), board.pits[1].map(p => [...p])], stores: [[...board.stores[0]], [...board.stores[1]]], hand: [...board.hand] });
function gate(board: BoardCheckpoint, next: Continuation): void {
    board.phase = { kind: "awaiting-recording", operationId: `board-${++board.sequence}`, next };
}
function animate(board: BoardCheckpoint, transfer: Transfer, next: Continuation): void {
    board.phase = { kind: "animating", operationId: `board-${++board.sequence}`, transfer, next };
}
function ended(board: BoardCheckpoint): boolean { return !board.hand.length && board.pits.some(side => side.every(pit => !pit.length)); }
function finish(board: BoardCheckpoint): void {
    const scores: [number, number] = [board.stores[0].length, board.stores[1].length];
    board.phase = { kind: "finished", result: { scores, winner: scores[0] === scores[1] ? "draw" : scores[0] > scores[1] ? 0 : 1 } };
}
/** Each transfer commits its ownership once; an animation only acknowledges its presentation. */
function continueMove(board: BoardCheckpoint, next: Continuation): void {
    const seat = board.activePlayer;
    switch (next.kind) {
        case "pickup": {
            const moving = board.pits[next.from.seat][next.from.pit].splice(0);
            if (!moving.length) { board.phase = { kind: "select" }; return; }
            board.hand = moving;
            animate(board, { kind: "pickup", from: next.from, to: next.from, moving: [...moving], released: [] }, { kind: "sow", cursor: next.from });
            return;
        }
        case "sow": {
            if (!board.hand.length) { continueMove(board, { kind: "land", at: next.cursor }); return; }
            const to = nextPlace(seat, next.cursor), moving = [...board.hand], shell = board.hand.shift()!;
            (to.pit === PIT_COUNT ? board.stores[to.seat] : board.pits[to.seat][to.pit]).push(shell);
            animate(board, { kind: "drop", from: next.cursor, to, moving, released: [shell] }, board.hand.length ? { kind: "sow", cursor: to } : { kind: "land", at: to });
            return;
        }
        case "land": {
            if (ended(board)) { continueMove(board, { kind: "sweep" }); return; }
            if (next.at.pit === PIT_COUNT) { gate(board, { kind: "choose" }); return; }
            if (board.pits[next.at.seat][next.at.pit].length > 1) { gate(board, { kind: "pickup", from: next.at }); return; }
            const from = opposite(next.at);
            if (next.at.seat === seat && board.pits[from.seat][from.pit].length) { gate(board, { kind: "capture", from }); return; }
            continueMove(board, { kind: "pass" }); return;
        }
        case "capture": {
            const moving = board.pits[next.from.seat][next.from.pit].splice(0);
            if (!moving.length) { continueMove(board, { kind: "pass" }); return; }
            board.stores[seat].push(...moving);
            animate(board, { kind: "capture", from: next.from, to: { seat, pit: PIT_COUNT }, moving, released: [...moving] }, { kind: "pass" });
            return;
        }
        case "pass":
            if (ended(board)) { continueMove(board, { kind: "sweep" }); return; }
            board.activePlayer = otherSeat(seat); board.phase = { kind: "select" }; return;
        case "choose":
            if (ended(board)) { continueMove(board, { kind: "sweep" }); return; }
            board.phase = { kind: "select" }; return;
        case "sweep":
            for (const owner of [0, 1] as const) for (let pit = 0; pit < PIT_COUNT; pit++) {
                const moving = board.pits[owner][pit].splice(0);
                if (!moving.length) continue;
                board.stores[owner].push(...moving);
                animate(board, { kind: "sweep", from: { seat: owner, pit }, to: { seat: owner, pit: PIT_COUNT }, moving, released: [...moving] }, { kind: "sweep" });
                return;
            }
            finish(board);
    }
}

/** Pure: no clocks, random numbers, browser APIs, physics objects or storage. Stale events are no-ops. */
export function transitionBoard(previous: BoardCheckpoint, event: BoardEvent): BoardCheckpoint {
    assertBoard(previous);
    const phase = previous.phase;
    if (event.type === "select" && !canSelect(previous, event.seat, event.pit)) return previous;
    if (event.type === "confirm" && (phase.kind !== "selected" || !canSelect(previous, event.seat, phase.pit))) return previous;
    if (event.type === "animation-completed" && (phase.kind !== "animating" || phase.operationId !== event.operationId)) return previous;
    if (event.type === "recording-saved" && (phase.kind !== "awaiting-recording" || phase.operationId !== event.operationId)) return previous;
    if (event.type === "recover" && (phase.kind === "finished" || phase.kind === "animating" || phase.kind === "awaiting-recording" || !ended(previous))) return previous;
    const board = clone(previous);
    if (event.type === "select") board.phase = { kind: "selected", pit: event.pit };
    else if (event.type === "confirm" && phase.kind === "selected") gate(board, { kind: "pickup", from: { seat: board.activePlayer, pit: phase.pit } });
    else if (event.type === "recording-saved" && phase.kind === "awaiting-recording") continueMove(board, phase.next);
    else if (event.type === "animation-completed" && phase.kind === "animating") {
        // Preserve the old pronunciation opportunity when sowing through the player's store.
        if (phase.transfer.kind === "drop" && phase.transfer.to.pit === PIT_COUNT && board.hand.length) gate(board, phase.next);
        else continueMove(board, phase.next);
    } else if (event.type === "recover") continueMove(board, { kind: "sweep" });
    assertBoard(board);
    return board;
}
