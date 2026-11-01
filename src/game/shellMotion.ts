import { BoardCheckpoint, ShellId } from "./model";
import { boardPositions, motionDuration, motionPoint, Point, shellPosition } from "./presentation";

interface MovingShell { index: number; from: Point; to: Point }
/** Presentation only: durable rules still own positions and operation completion. */
export class ShellMotion {
    readonly positions: Float32Array;
    private readonly index: Map<ShellId, number>;
    private key = "";
    private moving: MovingShell[] = [];
    private elapsed = 0;
    private duration = 0;
    private operation: string | null = null;
    private sent = false;
    private readonly point: Point = { x: 0, y: 0, z: 0 };
    constructor(readonly ids: readonly ShellId[]) {
        this.index = new Map(ids.map((id, i) => [id, i]));
        this.positions = new Float32Array(ids.length * 3);
    }
    get active() { return this.operation !== null && !this.sent; }
    private write(index: number, point: Point) {
        const start = index * 3;
        this.positions[start] = point.x; this.positions[start + 1] = point.y; this.positions[start + 2] = point.z;
    }
    checkpoint(board: BoardCheckpoint): boolean {
        const key = board.sequence + ":" + board.phase.kind;
        if (this.key === key) return false;
        this.key = key; this.elapsed = 0; this.sent = false; this.moving = []; this.operation = null;
        const positions = boardPositions(board);
        for (const [id, point] of positions) this.write(this.index.get(id)!, point);
        if (board.phase.kind === "animating") {
            const { transfer, operationId } = board.phase;
            this.duration = motionDuration(transfer); this.operation = operationId;
            this.moving = transfer.moving.map((id, i) => ({
                index: this.index.get(id)!, from: shellPosition(transfer.from, i, transfer.kind === "drop"), to: positions.get(id)!,
            }));
            for (const shell of this.moving) this.write(shell.index, shell.from);
        }
        return true;
    }
    /** Caller supplies foreground, unpaused time. Return a completion at most once per checkpoint. */
    advance(delta: number): string | null {
        if (!this.active || !Number.isFinite(delta) || delta <= 0) return null;
        // Match the previous world's 0.5 s catch-up cap without slowing 10–15 fps devices.
        this.elapsed = Math.min(this.duration, this.elapsed + Math.min(delta, 0.5));
        const t = this.elapsed / this.duration;
        for (const shell of this.moving) this.write(shell.index, motionPoint(shell.from, shell.to, t, this.point));
        if (t < 1) return null;
        this.sent = true; return this.operation;
    }
}
