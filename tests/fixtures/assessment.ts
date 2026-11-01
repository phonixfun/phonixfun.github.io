import { createSession } from "../../src/session/model";
import { SessionController } from "../../src/session/controller";
import { parseVocabulary, THEME_IDS, VocabularyItem } from "../../src/session/vocabulary";
import { LocalRepository } from "../../src/storage/repository";

/** Silent PCM WAV, used only by tests. Never accesses a microphone or changes production capture policy. */
export function testWav(): Blob {
    const rate = 8000, bytes = new Uint8Array(44 + rate * 3 * 2), view = new DataView(bytes.buffer);
    const text = (offset: number, value: string) => { for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i); };
    text(0, "RIFF"); view.setUint32(4, bytes.length - 8, true); text(8, "WAVE"); text(12, "fmt "); view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    text(36, "data"); view.setUint32(40, bytes.length - 44, true); return new Blob([bytes], { type: "audio/wav" });
}
let next = 0;
export async function assessmentFixture(repository: LocalRepository, vocabulary: VocabularyItem[] = [{ id: "one", text: 'Say "hello", Déwi\n你好', durationSeconds: 3 }, { id: "two", text: "Going", durationSeconds: 3 }], id = () => `fixture-${++next}`) {
    const catalog = parseVocabulary({ schemaVersion: 1, version: "test-v1", themes: Object.fromEntries(THEME_IDS.map(id => [id, vocabulary])) });
    const student = { name: "QA Déwi 同名", schoolName: "Sekolah, Uji", gradeLevel: "4A" };
    const bundle = createSession(catalog, "1", [student, student], { id, now: "2026-11-01T10:00:00.000Z" });
    const board = bundle.session.board;
    board.stores = [board.pits[0].flat(), board.pits[1].flat()]; board.pits = [Array.from({ length: 7 }, () => []), Array.from({ length: 7 }, () => [])];
    board.phase = { kind: "finished", result: { scores: [49, 49], winner: "draw" } };
    await repository.createSession(bundle);
    const controller = new SessionController(repository); await controller.open(bundle.session.id);
    while (controller.getSnapshot().prompt) {
        const prompt = controller.getSnapshot().prompt!;
        await repository.saveRecording({ id: id(), promptId: prompt.id, status: "complete", startedAt: "2026-11-01T10:00:00.000Z", endedAt: "2026-11-01T10:00:03.000Z", actualDurationMs: 3000 }, testWav());
        await controller.recordingSaved(bundle.session.id);
    }
    controller.leave(); return repository.getAssessmentSnapshot(bundle.session.id);
}
