import { BoardCheckpoint, PIT_COUNT, Place, Transfer } from "./model";
export interface Point { x: number; y: number; z: number }
export function placePosition({ seat, pit }: Place): Point {
    return { x: (pit * 0.07 - 0.21) * (seat === 0 ? 1 : -1), y: 0.034, z: pit === PIT_COUNT ? 0 : seat * 0.07 - 0.035 };
}
export function shellPosition(place: Place, index: number, held = false): Point {
    const center = placePosition(place);
    const angle = index * 2.399963, ring = index % 7;
    const radius = held ? 0.005 * Math.sqrt(ring) : 0.007 * Math.sqrt(ring);
    return { x: center.x + Math.cos(angle) * radius, z: center.z + Math.sin(angle) * radius, y: center.y + (held ? 0.065 : 0) + Math.floor(index / 7) * 0.006 };
}
export function boardPositions(board: BoardCheckpoint): Map<string, Point> {
    const positions = new Map<string, Point>();
    for (const seat of [0, 1] as const) {
        board.pits[seat].forEach((shells, pit) => shells.forEach((id, index) => positions.set(id, shellPosition({ seat, pit }, index))));
        board.stores[seat].forEach((id, index) => positions.set(id, shellPosition({ seat, pit: PIT_COUNT }, index)));
    }
    const phase = board.phase;
    const handAt = phase.kind === "animating" ? phase.transfer.to : phase.kind === "awaiting-recording" && phase.next.kind === "sow" ? phase.next.cursor : { seat: board.activePlayer, pit: 0 };
    board.hand.forEach((id, index) => positions.set(id, shellPosition(handAt, index, true)));
    return positions;
}
export function motionDuration(transfer: Transfer): number { return transfer.kind === "drop" ? 0.45 : transfer.kind === "pickup" ? 0.35 : 0.7; }
/** Writes into a reusable object; zero/large deltas cannot skip the completion boundary. */
export function motionPoint(from: Point, to: Point, progress: number, target: Point): Point {
    const t = Math.min(1, Math.max(0, progress)), ease = t * t * (3 - 2 * t);
    target.x = from.x + (to.x - from.x) * ease;
    target.z = from.z + (to.z - from.z) * ease;
    target.y = from.y + (to.y - from.y) * ease + Math.sin(Math.PI * t) * 0.025;
    return target;
}
