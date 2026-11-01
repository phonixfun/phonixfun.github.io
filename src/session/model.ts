import { assertBoard, BoardCheckpoint, createInitialBoard, Pair, Seat } from "../game/model";
import { ThemeId, THEME_IDS, validateItems, ValidationError, VocabularyCatalog, VocabularyItem } from "./vocabulary";

export interface PlayerInput { name: string; schoolName: string; gradeLevel: string }
export interface Participant extends PlayerInput { id: string; sessionId: string; seat: Seat }
export type Score = null | 0 | 1 | 2;
export type SessionStatus = "active" | "board-finished" | "coverage" | "assessment" | "complete" | "abandoned";
export interface RecordingSaved {
    type: "recording-saved";
    sessionId: string;
    attemptId: string;
    promptId: string;
    playerId: string;
    itemId: string;
    operationId: string;
}
export interface Session {
    id: string;
    schemaVersion: 2;
    revision: number;
    createdAt: string;
    updatedAt: string;
    participantIds: Pair<string>;
    themeId: ThemeId;
    vocabularyVersion: string;
    vocabulary: VocabularyItem[];
    status: SessionStatus;
    board: BoardCheckpoint;
    completedItems: Pair<string[]>;
    assessments: Pair<{ status: "draft" | "completed"; revision: number; completedAt?: string }>;
    pendingCompletions: RecordingSaved[];
    currentPromptId: string | null;
    repeatCursor: Pair<number>;
    nextCoverageSeat: Seat;
}
export interface SessionBundle { session: Session; participants: Pair<Participant> }
export interface Prompt {
    id: string;
    sessionId: string;
    playerId: string;
    itemId: string;
    text: string;
    durationSeconds: number;
    operationId: string;
    context: "game" | "coverage";
    status: "pending" | "recorded" | "applied";
    createdAt: string;
}
export interface RecordingAttempt {
    id: string;
    promptId: string;
    sessionId: string;
    playerId: string;
    itemId: string;
    text: string;
    requestedDurationSeconds: number;
    actualDurationMs: number;
    startedAt: string;
    endedAt: string;
    mimeType: string;
    byteSize: number;
    blobId: string | null;
    status: "complete" | "interrupted" | "failed";
    failureReason?: string;
}
export interface Assessment {
    sessionId: string;
    playerId: string;
    itemId: string;
    score: Score;
    revision: number;
    updatedAt: string;
}
export type SessionEvent = RecordingSaved
    | { type: "select"; seat: Seat; pit: number }
    | { type: "confirm"; seat: Seat }
    | { type: "prompt-assigned"; prompt: Prompt }
    | { type: "animation-completed"; sessionId: string; operationId: string }
    | { type: "board-finished"; board: BoardCheckpoint }
    | { type: "coverage-completed"; sessionId: string }
    | { type: "score-saved"; assessment: Assessment }
    | { type: "pause" | "reset"; sessionId: string };

export const PLAYER_FIELD_LIMITS: Record<keyof PlayerInput, number> = { name: 100, schoolName: 160, gradeLevel: 30 };
export function validatePlayer(input: PlayerInput): PlayerInput {
    const result = {} as PlayerInput;
    for (const key of Object.keys(PLAYER_FIELD_LIMITS) as (keyof PlayerInput)[]) {
        const value = input?.[key];
        if (typeof value !== "string" || !value.trim() || value.trim().length > PLAYER_FIELD_LIMITS[key]) throw new ValidationError(`Invalid player field: ${key}`);
        result[key] = value.trim();
    }
    return result;
}

export function newId(): string {
    if (!globalThis.crypto?.getRandomValues) throw new Error("Secure identifiers are unavailable.");
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

export function createSession(catalog: VocabularyCatalog, themeId: ThemeId, players: Pair<PlayerInput>, options: { id?: () => string; now?: string; firstPlayer?: Seat } = {}): SessionBundle {
    if (!THEME_IDS.includes(themeId) || !Array.isArray(players) || players.length !== 2) throw new ValidationError("A theme and two players are required.");
    const id = options.id ?? newId;
    const now = options.now ?? new Date().toISOString();
    const sessionId = id();
    const participants = players.map((player, seat) => ({ ...validatePlayer(player), id: id(), sessionId, seat: seat as Seat })) as Pair<Participant>;
    const bundle: SessionBundle = {
        participants,
        session: {
            id: sessionId, schemaVersion: 2, revision: 0, createdAt: now, updatedAt: now,
            participantIds: [participants[0].id, participants[1].id], themeId, vocabularyVersion: catalog.version,
            vocabulary: validateItems(catalog.themes[themeId]), status: "active", board: createInitialBoard(options.firstPlayer ?? 0),
            completedItems: [[], []], assessments: [{ status: "draft", revision: 0 }, { status: "draft", revision: 0 }], pendingCompletions: [],
            currentPromptId: null, repeatCursor: [0, 0], nextCoverageSeat: 0,
        },
    };
    assertBundle(bundle);
    return bundle;
}

export function assertSession(session: Session): void {
    if (!session || typeof session.id !== "string" || !session.id || session.schemaVersion !== 2 || !THEME_IDS.includes(session.themeId) ||
        typeof session.vocabularyVersion !== "string" || !session.vocabularyVersion.trim() || !Number.isFinite(Date.parse(session.createdAt)) ||
        !Number.isFinite(Date.parse(session.updatedAt)) || !Number.isSafeInteger(session.revision) || session.revision < 0 ||
        !["active", "board-finished", "coverage", "assessment", "complete", "abandoned"].includes(session.status)) throw new ValidationError("Invalid session.");
    if (!Array.isArray(session.participantIds) || session.participantIds.length !== 2 || session.participantIds.some(id => typeof id !== "string" || !id) ||
        new Set(session.participantIds).size !== 2) throw new ValidationError("A session requires two distinct participants.");
    validateItems(session.vocabulary);
    assertBoard(session.board);
    if ((session.currentPromptId !== null && (typeof session.currentPromptId !== "string" || !session.currentPromptId)) ||
        ![0, 1].includes(session.nextCoverageSeat) || !Array.isArray(session.repeatCursor) || session.repeatCursor.length !== 2 ||
        session.repeatCursor.some(value => !Number.isSafeInteger(value) || value < 0)) throw new ValidationError("Invalid session progress.");
    const assignedIds = new Set(session.vocabulary.map(item => item.id));
    if (!Array.isArray(session.completedItems) || session.completedItems.length !== 2 || session.completedItems.some(items =>
        !Array.isArray(items) || new Set(items).size !== items.length || items.some(id => !assignedIds.has(id)))) throw new ValidationError("Invalid recording coverage.");
    if (!Array.isArray(session.assessments) || session.assessments.length !== 2 || session.assessments.some((assessment, seat) =>
        !assessment || !["draft", "completed"].includes(assessment.status) || !Number.isSafeInteger(assessment.revision) || assessment.revision < 0 ||
        (assessment.completedAt !== undefined && !Number.isFinite(Date.parse(assessment.completedAt))) ||
        (assessment.status === "completed" && session.completedItems[seat].length !== assignedIds.size))) throw new ValidationError("Invalid assessment state.");
    if (!Array.isArray(session.pendingCompletions) || session.pendingCompletions.some(event => !event || event.type !== "recording-saved" ||
        event.sessionId !== session.id || !session.participantIds.includes(event.playerId) || !assignedIds.has(event.itemId) ||
        !event.attemptId || !event.promptId || !event.operationId || !session.completedItems[participantSeat(session, event.playerId)].includes(event.itemId)) ||
        new Set(session.pendingCompletions.map(event => event.attemptId)).size !== session.pendingCompletions.length) throw new ValidationError("Invalid pending recording completion.");
    if (session.status === "complete" && (session.board.phase.kind !== "finished" || session.assessments.some(a => a.status !== "completed"))) throw new ValidationError("Session completion requires a board result and both assessments.");
}

export function assertBundle({ session, participants }: SessionBundle): void {
    assertSession(session);
    if (!Array.isArray(participants) || participants.length !== 2 || participants.some((p, seat) => !p || !p.id || p.sessionId !== session.id || p.seat !== seat || session.participantIds[seat] !== p.id)) throw new ValidationError("Invalid participant association.");
    participants.forEach(validatePlayer);
}

export function assertScore(score: unknown): asserts score is Score {
    if (score !== null && score !== 0 && score !== 1 && score !== 2) throw new ValidationError("Score must be unset, 0, 1, or 2.");
}

export function participantSeat(session: Session, playerId: string): Seat {
    const seat = session.participantIds.indexOf(playerId);
    if (seat === -1) throw new ValidationError("Participant does not belong to this session.");
    return seat as Seat;
}

export function sessionItem(session: Session, itemId: string): VocabularyItem {
    const item = session.vocabulary.find(item => item.id === itemId);
    if (!item) throw new ValidationError("Item is not assigned to this session.");
    return item;
}
