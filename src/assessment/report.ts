import { text as t } from "../data/messages";
import { Assessment, assertScore, Participant, participantSeat, RecordingAttempt, SessionBundle } from "../session/model";
import { isRecord, THEME_IDS, ThemeId, validateItems, ValidationError } from "../session/vocabulary";

export interface AssessmentSnapshot extends SessionBundle { grades: Assessment[]; attempts: RecordingAttempt[] }
export interface ReportItem { id: string; text: string; durationSeconds: number; attemptIds: string[]; score: 0 | 1 | 2 }
export interface PlayerReport {
    schemaVersion: 1;
    reportRevision: number;
    sessionId: string;
    sessionDate: string;
    assessedAt: string;
    themeId: ThemeId;
    vocabularyVersion: string;
    player: Participant;
    items: ReportItem[];
}

/** One player's committed grades; board scores never enter the assessment total. */
export function createPlayerReport(snapshot: AssessmentSnapshot, playerId: string): PlayerReport {
    const { session, participants, attempts, grades } = snapshot;
    const seat = participantSeat(session, playerId), assessment = session.assessments[seat];
    if (assessment.status !== "completed" || session.completedItems[seat].length !== session.vocabulary.length) throw new ValidationError(t("Selesaikan penilaian pemain ini terlebih dahulu."));
    const items = session.vocabulary.map(item => {
        const score = grades.find(grade => grade.playerId === playerId && grade.itemId === item.id)?.score;
        assertScore(score);
        if (score === null) throw new ValidationError(t("Ada kata yang belum dinilai."));
        return { ...item, score, attemptIds: attempts.filter(a => a.playerId === playerId && a.itemId === item.id).map(a => a.id) };
    });
    return {
        schemaVersion: 1, reportRevision: assessment.revision, sessionId: session.id, sessionDate: session.createdAt,
        assessedAt: assessment.completedAt ?? session.updatedAt, themeId: session.themeId, vocabularyVersion: session.vocabularyVersion,
        player: { ...participants[seat] }, items,
    };
}

function text(value: unknown, max: number): value is string { return typeof value === "string" && value.trim().length > 0 && value.length <= max; }
/** Validate untrusted receiver data and reconstruct only the known fields. Never render payload HTML. */
export function validateReport(value: unknown): PlayerReport {
    if (!isRecord(value) || value.schemaVersion !== 1 || !Number.isSafeInteger(value.reportRevision) || (value.reportRevision as number) < 1 ||
        !text(value.sessionId, 100) || !text(value.sessionDate, 40) || !Number.isFinite(Date.parse(value.sessionDate)) ||
        !text(value.assessedAt, 40) || !Number.isFinite(Date.parse(value.assessedAt)) || !THEME_IDS.includes(value.themeId as ThemeId) ||
        !text(value.vocabularyVersion, 100) || !isRecord(value.player) || !Array.isArray(value.items) || value.items.length > 1000) throw new ValidationError(t("Laporan tidak valid atau versinya belum didukung."));
    const p = value.player;
    if (!text(p.id, 100) || p.sessionId !== value.sessionId || (p.seat !== 0 && p.seat !== 1) || !text(p.name, 100) || !text(p.schoolName, 160) || !text(p.gradeLevel, 30)) throw new ValidationError(t("Identitas pemain tidak valid."));
    const vocabulary = validateItems(value.items);
    const allAttempts = new Set<string>();
    const items = vocabulary.map((item, index) => {
        const row = value.items as Record<string, unknown>[];
        const { score, attemptIds } = row[index]; assertScore(score);
        if (score === null || !Array.isArray(attemptIds) || !attemptIds.length || attemptIds.length > 10000 || attemptIds.some(id => !text(id, 120) || allAttempts.has(id) || !allAttempts.add(id))) throw new ValidationError(t("Nilai atau rekaman laporan tidak valid."));
        return { ...item, score, attemptIds: [...attemptIds] as string[] };
    });
    return { schemaVersion: 1, reportRevision: value.reportRevision as number, sessionId: value.sessionId, sessionDate: value.sessionDate, assessedAt: value.assessedAt,
        themeId: value.themeId as ThemeId, vocabularyVersion: value.vocabularyVersion,
        player: { id: p.id, sessionId: p.sessionId, seat: p.seat, name: p.name, schoolName: p.schoolName, gradeLevel: p.gradeLevel }, items };
}
export const reportTotal = (report: PlayerReport) => report.items.reduce((sum, item) => sum + item.score, 0);
