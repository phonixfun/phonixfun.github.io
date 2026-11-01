import { Seat } from "../game/model";
import { BoardInput, otherSeat, transitionBoard } from "../game/rules";
import { nextItem, remainingSeat } from "./coverage";
import { assertSession, participantSeat, Prompt, RecordingSaved, Session } from "./model";
import { ValidationError } from "./vocabulary";

export type SessionTransition = BoardInput
    | { type: "recording-saved"; event: RecordingSaved; prompt: Prompt };

export function transitionSession(previous: Session, action: SessionTransition, now: string): { session: Session; prompt: Prompt | null; appliedPromptId: string | null } {
    assertSession(previous);
    if (previous.status === "abandoned" || previous.status === "complete") return { session: previous, prompt: null, appliedPromptId: null };
    let session: Session = { ...previous, repeatCursor: [...previous.repeatCursor], pendingCompletions: [...previous.pendingCompletions] };
    let appliedPromptId: string | null = null;
    if (action.type === "recording-saved") {
        const { event, prompt } = action;
        if (event.sessionId !== session.id || event.promptId !== session.currentPromptId || prompt.id !== event.promptId || prompt.status !== "recorded" ||
            event.operationId !== prompt.operationId || event.itemId !== prompt.itemId || event.playerId !== prompt.playerId || prompt.sessionId !== session.id) throw new ValidationError("Recording completion does not match the pending prompt.");
        const seat = participantSeat(session, event.playerId);
        if (prompt.context === "game") {
            if (session.board.phase.kind !== "awaiting-recording" || session.board.phase.operationId !== event.operationId || session.board.activePlayer !== seat) throw new ValidationError("Recording belongs to a different board operation.");
            session.board = transitionBoard(session.board, { type: "recording-saved", operationId: event.operationId });
        } else {
            if (session.board.phase.kind !== "finished") throw new ValidationError("Coverage prompts require a finished board.");
            session.nextCoverageSeat = otherSeat(seat);
        }
        session.repeatCursor[seat]++;
        session.currentPromptId = null;
        session.pendingCompletions = session.pendingCompletions.filter(pending => pending.attemptId !== event.attemptId);
        appliedPromptId = prompt.id;
    } else session.board = transitionBoard(previous.board, action);

    let prompt: Prompt | null = null;
    let seat: Seat | null = null, operationId: string | null = null, context: Prompt["context"] = "game";
    if (session.board.phase.kind === "awaiting-recording") {
        seat = session.board.activePlayer; operationId = session.board.phase.operationId;
    } else if (session.board.phase.kind === "finished") {
        seat = remainingSeat(session); context = "coverage";
        session.status = seat === null ? "assessment" : "coverage";
        if (seat !== null) operationId = `coverage-${seat}-${nextItem(session, seat).id}`;
    }
    if (seat !== null && operationId && !session.currentPromptId) {
        const item = nextItem(session, seat);
        prompt = { id: `${session.id}:${operationId}`, sessionId: session.id, playerId: session.participantIds[seat], itemId: item.id, text: item.text,
            durationSeconds: item.durationSeconds, operationId, context, status: "pending", createdAt: now };
        session.currentPromptId = prompt.id;
    }
    if (session.board === previous.board && !appliedPromptId && !prompt && session.status === previous.status) return { session: previous, prompt: null, appliedPromptId: null };
    session = { ...session, revision: previous.revision + 1, updatedAt: now };
    assertSession(session);
    return { session, prompt, appliedPromptId };
}
