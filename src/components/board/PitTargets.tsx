import { useRef, useState } from "react";
import { ThreeEvent } from "@react-three/fiber";
import { Seat } from "../../game/model";
import { canSelect } from "../../game/rules";
import { placePosition } from "../../game/presentation";
import { controller, useSession } from "../../session/client";
import { useGraphics } from "../../contexts/GraphicsContext";

export function PitTargets() { return <>{([0, 1] as const).flatMap(seat => Array.from({ length: 7 }, (_, pit) => <Pit key={`${seat}-${pit}`} seat={seat} pit={pit} />))}</>; }
function Pit({ seat, pit }: { seat: Seat; pit: number }) {
    const view = useSession(), [hover, setHover] = useState(false);
    const graphics = useGraphics();
    const down = useRef<{ id: number; x: number; y: number } | null>(null);
    const position = placePosition({ seat, pit });
    const board = view.session?.board;
    const enabled = graphics.ready && !!board && !view.busy && !view.paused && !view.error && canSelect(board, seat, pit);
    const selected = board?.phase.kind === "selected" && board.activePlayer === seat && board.phase.pit === pit;
    function release(event: ThreeEvent<PointerEvent>) {
        event.stopPropagation(); const start = down.current; down.current = null;
        if (enabled && start?.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) <= 8) void controller.select(seat, pit);
    }
    // Invisible meshes remain raycastable, but the renderer skips their draw call.
    // The circle keeps the old cylinder's top surface height (0.0316 + 0.001).
    return <mesh visible={selected || (hover && enabled)} position={[position.x, 0.0326, position.z]} rotation-x={-Math.PI / 2}
        onPointerEnter={() => setHover(true)} onPointerLeave={() => { setHover(false); down.current = null; }}
        onPointerDown={event => { event.stopPropagation(); if (enabled) down.current = { id: event.pointerId, x: event.clientX, y: event.clientY }; }}
        onPointerUp={release} onPointerCancel={() => { down.current = null; }}>
        <circleGeometry args={[0.028, 24]} />
        <meshBasicMaterial color={selected ? "#ffda76" : "#92e6ad"} transparent opacity={selected ? 0.65 : hover && enabled ? 0.3 : 0} depthWrite={false} />
    </mesh>;
}
