import { ValidationError } from "../session/vocabulary";

export type Seat = 0 | 1;
export type Pair<T> = [T, T];
export type ShellId = string;
export const PIT_COUNT = 7;
export const SHELL_COUNT = 98;

export interface BoardResult {
    scores: Pair<number>;
    winner: Seat | "draw";
}

export interface Place { seat: Seat; pit: number } // pit 7 is the seat's store
export type Continuation =
    | { kind: "pickup"; from: Place }
    | { kind: "sow"; cursor: Place }
    | { kind: "land"; at: Place }
    | { kind: "capture"; from: Place }
    | { kind: "pass" }
    | { kind: "choose" }
    | { kind: "sweep" };
export interface Transfer {
    kind: "pickup" | "drop" | "capture" | "sweep";
    from: Place;
    to: Place;
    moving: ShellId[];
    released: ShellId[];
}

export type BoardPhase =
    | { kind: "select" }
    | { kind: "selected"; pit: number }
    | { kind: "awaiting-recording"; operationId: string; next: Continuation }
    | { kind: "animating"; operationId: string; transfer: Transfer; next: Continuation }
    | { kind: "finished"; result: BoardResult };

export interface BoardCheckpoint {
    sequence: number;
    pits: Pair<ShellId[][]>;
    stores: Pair<ShellId[]>;
    hand: ShellId[];
    activePlayer: Seat;
    phase: BoardPhase;
}

export function createInitialBoard(firstPlayer: Seat = 0): BoardCheckpoint {
    const pits = ([0, 1] as const).map(seat => Array.from({ length: PIT_COUNT }, (_, pit) =>
        Array.from({ length: 7 }, (_, shell) => `shell-${seat}-${pit}-${shell}`))) as Pair<ShellId[][]>;
    return { sequence: 0, pits, stores: [[], []], hand: [], activePlayer: firstPlayer, phase: { kind: "select" } };
}

export function assertPlace(place: Place): void {
    if (!place || ![0, 1].includes(place.seat) || !Number.isInteger(place.pit) || place.pit < 0 || place.pit > PIT_COUNT) throw new ValidationError("Invalid board destination.");
}
function assertContinuation(next: Continuation): void {
    if (!next || !["pickup", "sow", "land", "capture", "pass", "choose", "sweep"].includes(next.kind)) throw new ValidationError("Invalid continuation.");
    if ("from" in next) { assertPlace(next.from); if (next.from.pit === PIT_COUNT) throw new ValidationError("Cannot pick up a store."); }
    if ("cursor" in next) assertPlace(next.cursor);
    if ("at" in next) assertPlace(next.at);
}

export function assertBoard(board: BoardCheckpoint): void {
    if (!board || !Number.isSafeInteger(board.sequence) || board.sequence < 0 || ![0, 1].includes(board.activePlayer) || !Array.isArray(board.pits) || board.pits.length !== 2 ||
        board.pits.some(pits => !Array.isArray(pits) || pits.length !== PIT_COUNT || pits.some(pit => !Array.isArray(pit))) ||
        !Array.isArray(board.stores) || board.stores.length !== 2 || board.stores.some(store => !Array.isArray(store)) || !Array.isArray(board.hand)) {
        throw new ValidationError("Invalid board layout.");
    }
    const shells = [...board.pits.flat(2), ...board.stores.flat(), ...board.hand];
    if (shells.length !== SHELL_COUNT || shells.some(id => typeof id !== "string" || !id) || new Set(shells).size !== SHELL_COUNT) {
        throw new ValidationError("The board must contain 98 unique shells, including carried shells.");
    }
    switch (board.phase?.kind) {
        case "select": break;
        case "selected":
            if (!Number.isInteger(board.phase.pit) || board.phase.pit < 0 || board.phase.pit >= PIT_COUNT) throw new ValidationError("Invalid selected pit.");
            break;
        case "awaiting-recording":
            if (!board.phase.operationId) throw new ValidationError("Missing operation ID.");
            assertContinuation(board.phase.next);
            break;
        case "animating": {
            if (!board.phase.operationId) throw new ValidationError("Missing operation ID.");
            assertContinuation(board.phase.next);
            const transfer = board.phase.transfer;
            if (!transfer || !["pickup", "drop", "capture", "sweep"].includes(transfer.kind)) throw new ValidationError("Invalid transfer.");
            assertPlace(transfer.from); assertPlace(transfer.to);
            if (!Array.isArray(transfer.moving) || !transfer.moving.length || new Set(transfer.moving).size !== transfer.moving.length || transfer.moving.some(id => !shells.includes(id)) ||
                !Array.isArray(transfer.released) || transfer.released.some(id => !transfer.moving.includes(id))) throw new ValidationError("Invalid transferred shells.");
            break;
        }
        case "finished": {
            if (!board.phase.result || !Array.isArray(board.phase.result.scores) || board.phase.result.scores.length !== 2) throw new ValidationError("Missing board result.");
            const { scores, winner } = board.phase.result;
            if (board.hand.length || board.pits.flat(2).length || scores[0] !== board.stores[0].length || scores[1] !== board.stores[1].length ||
                winner !== (scores[0] === scores[1] ? "draw" : scores[0] > scores[1] ? 0 : 1)) throw new ValidationError("Invalid board result.");
            break;
        }
        default: throw new ValidationError("Invalid board phase.");
    }
}
