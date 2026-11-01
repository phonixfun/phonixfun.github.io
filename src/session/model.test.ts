import { describe, expect, it } from "@jest/globals";
import { assertBoard, createInitialBoard } from "../game/model";
import { assertScore, assertSession, createSession, participantSeat } from "./model";
import { parseVocabulary, THEME_IDS, validateItems, VocabularyCatalog } from "./vocabulary";

export function catalog(): VocabularyCatalog {
    return parseVocabulary({ schemaVersion: 1, version: "test-v1", themes: Object.fromEntries(THEME_IDS.map(id => [id, [{ id: "word", text: "Going", durationSeconds: 3 }]])) });
}

describe("vocabulary and session contracts", () => {
    it("validates all themes and preserves configurable sentence duration", () => {
        const data = catalog();
        data.themes["1"][0] = { id: "sentence", text: "I am going to school.", durationSeconds: 6 };
        expect(parseVocabulary(data).themes["1"][0].durationSeconds).toBe(6);
        expect(() => parseVocabulary({ ...data, schemaVersion: 2 })).toThrow();
        expect(() => parseVocabulary({ ...data, themes: {} })).toThrow();
    });
    it.each([0, -1, NaN, Infinity, "3", 31])("rejects invalid duration %s", durationSeconds => {
        expect(() => validateItems([{ id: "word", text: "Going", durationSeconds }])).toThrow();
    });
    it("rejects malformed/empty/duplicate items and supports singleton lists", () => {
        expect(() => validateItems([])).toThrow();
        expect(() => validateItems(["Going"])).toThrow();
        expect(() => validateItems([{ id: "a", text: " ", durationSeconds: 3 }])).toThrow();
        expect(() => validateItems([...catalog().themes["1"], ...catalog().themes["1"]])).toThrow();
        expect(validateItems(catalog().themes["1"])).toHaveLength(1);
    });
    it("gives same-name participants different IDs and snapshots vocabulary", () => {
        let id = 0;
        const source = catalog();
        const student = { name: "  Déwi  ", schoolName: "Sekolah Utama", gradeLevel: "4A" };
        const bundle = createSession(source, "1", [student, student], { id: () => String(++id), firstPlayer: 1 });
        expect(bundle.participants.map(p => p.name)).toEqual(["Déwi", "Déwi"]);
        expect(bundle.participants[0].id).not.toBe(bundle.participants[1].id);
        expect(bundle.session.board.activePlayer).toBe(1);
        source.themes["1"][0] = { id: "word", text: "Changed", durationSeconds: 20 };
        expect(bundle.session.vocabulary[0]).toEqual({ id: "word", text: "Going", durationSeconds: 3 });
        expect(() => participantSeat(bundle.session, "other-session-player")).toThrow();
        expect(() => createSession(source, "1", [student, { ...student, name: " " }])).toThrow();
    });
    it("distinguishes an unset score from zero and rejects other values", () => {
        for (const score of [null, 0, 1, 2]) expect(() => assertScore(score)).not.toThrow();
        for (const score of [undefined, -1, 3, 0.5, "0"]) expect(() => assertScore(score)).toThrow();
    });
    it("rejects invalid persisted coverage and premature session completion", () => {
        let id = 0;
        const student = { name: "Student", schoolName: "School", gradeLevel: "4" };
        const { session } = createSession(catalog(), "1", [student, student], { id: () => String(++id) });
        session.completedItems[0] = ["unknown"];
        expect(() => assertSession(session)).toThrow();
        session.completedItems = [[], []]; session.status = "complete";
        expect(() => assertSession(session)).toThrow();
        session.status = "active"; session.revision = -1;
        expect(() => assertSession(session)).toThrow();
    });
});

describe("board invariants", () => {
    it("conserves 98 unique shells across pits, stores and the hand", () => {
        const board = createInitialBoard();
        assertBoard(board);
        board.hand = board.pits[0][0].splice(0);
        expect(() => assertBoard(board)).not.toThrow();
        board.stores[0].push(board.hand.pop()!);
        expect(() => assertBoard(board)).not.toThrow();
        board.hand.push(board.stores[0][0]);
        expect(() => assertBoard(board)).toThrow();
    });
    it("requires a finished board to be fully collected and its winner to match the stores", () => {
        const board = createInitialBoard();
        board.stores = [board.pits[0].flat(), board.pits[1].flat()];
        board.pits = [Array.from({ length: 7 }, () => []), Array.from({ length: 7 }, () => [])];
        board.phase = { kind: "finished", result: { scores: [49, 49], winner: "draw" } };
        expect(() => assertBoard(board)).not.toThrow();
        board.phase.result.winner = 0;
        expect(() => assertBoard(board)).toThrow();
    });
});
