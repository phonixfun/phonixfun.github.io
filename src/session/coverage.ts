import { Seat } from "../game/model";
import { otherSeat } from "../game/rules";
import { Session } from "./model";

export function missingItems(session: Session, seat: Seat) {
    return session.vocabulary.filter(item => !session.completedItems[seat].includes(item.id));
}
export function nextItem(session: Session, seat: Seat) {
    return missingItems(session, seat)[0] ?? session.vocabulary[session.repeatCursor[seat] % session.vocabulary.length];
}
export function remainingSeat(session: Session): Seat | null {
    const first = session.nextCoverageSeat;
    return missingItems(session, first).length ? first : missingItems(session, otherSeat(first)).length ? otherSeat(first) : null;
}
