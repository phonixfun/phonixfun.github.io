import { text as t } from "../data/messages";
import { Score } from "../session/model";
import { LocalRepository, StorageError } from "../storage/repository";
import { AssessmentSnapshot } from "./report";

export interface GradeCell { score: Score; revision: number; state: "saved" | "pending" | "error"; error?: string; conflict?: boolean }
export interface GradeView { data: AssessmentSnapshot | null; cells: Record<string, GradeCell>; loading: boolean; finishing: string | null; error: string | null }
export const gradeKey = (playerId: string, itemId: string) => JSON.stringify([playerId, itemId]);
export function assessmentError(error: unknown): string {
    if (error instanceof StorageError) {
        if (error.code === "quota") return t("Penyimpanan penuh. Nilai belum tersimpan; kosongkan ruang lalu coba lagi.");
        if (error.code === "conflict") return t("Data berubah di tab lain. Muat ulang data tersimpan sebelum melanjutkan.");
        if (error.code === "missing") return t("Sesi atau audio tidak ditemukan. Muat ulang data tersimpan.");
    }
    return t("Perubahan belum tersimpan. Tetap di halaman ini dan coba lagi.");
}

/** Coalesces rapid edits, serializes durable writes and never labels an older acknowledgement as the latest save. */
export class AssessmentController {
    private view: GradeView = { data: null, cells: {}, loading: true, finishing: null, error: null };
    private listeners = new Set<() => void>();
    private queue = new Map<string, { playerId: string; itemId: string; score: Score; token: number }>();
    private running = false;
    private generation = 0;
    private sequence = 0;
    constructor(private readonly repository: LocalRepository, readonly id: string) {}
    getSnapshot = () => this.view;
    subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
    private publish(patch: Partial<GradeView>) { this.view = { ...this.view, ...patch }; this.listeners.forEach(listener => listener()); }
    private merge(data: AssessmentSnapshot) {
        const cells = { ...this.view.cells };
        for (const player of data.participants) for (const item of data.session.vocabulary) {
            const key = gradeKey(player.id, item.id), grade = data.grades.find(g => g.playerId === player.id && g.itemId === item.id);
            if (!cells[key] || cells[key].state === "saved") cells[key] = { score: grade?.score ?? null, revision: grade?.revision ?? 0, state: "saved" };
        }
        this.publish({ data, cells, loading: false });
    }
    async load() {
        if (this.running || this.view.finishing) return;
        const generation = ++this.generation;
        this.queue.clear(); this.publish({ loading: true, error: null, cells: {}, data: null });
        try { const data = await this.repository.getAssessmentSnapshot(this.id); if (generation === this.generation) this.merge(data); }
        catch (error) { if (generation === this.generation) this.publish({ loading: false, error: assessmentError(error) }); }
    }
    dispose() { this.generation++; this.queue.clear(); }
    hasUnsaved(playerId?: string) {
        return Object.entries(this.view.cells).some(([key, cell]) => cell.state !== "saved" && (!playerId || JSON.parse(key)[0] === playerId));
    }
    edit(playerId: string, itemId: string, score: Score) {
        const key = gradeKey(playerId, itemId), cell = this.view.cells[key];
        if (!cell || this.view.loading || this.view.finishing === playerId || cell.conflict) return;
        this.queue.set(key, { playerId, itemId, score, token: ++this.sequence });
        this.publish({ error: null, cells: { ...this.view.cells, [key]: { ...cell, score, state: "pending", error: undefined } } });
        void this.pump();
    }
    private async pump() {
        if (this.running) return;
        this.running = true; const generation = this.generation;
        try {
            while (this.queue.size && generation === this.generation) {
                const [key, edit] = this.queue.entries().next().value!;
                try {
                    const grade = await this.repository.saveScore(this.id, edit.playerId, edit.itemId, edit.score, this.view.cells[key].revision);
                    if (generation !== this.generation) return;
                    this.publish({ cells: { ...this.view.cells, [key]: { ...this.view.cells[key], revision: grade.revision, state: "pending" } } });
                    const data = await this.repository.getAssessmentSnapshot(this.id);
                    if (generation !== this.generation) return;
                    const latest = this.queue.get(key)?.token === edit.token;
                    if (latest) this.queue.delete(key);
                    this.view = { ...this.view, cells: { ...this.view.cells, [key]: { ...this.view.cells[key], state: latest ? "saved" : "pending" } } };
                    this.merge(data);
                } catch (error) {
                    if (generation !== this.generation) return;
                    this.queue.delete(key);
                    this.publish({ cells: { ...this.view.cells, [key]: { ...this.view.cells[key], state: "error", error: assessmentError(error), conflict: error instanceof StorageError && error.code === "conflict" } } });
                }
            }
        } finally { this.running = false; }
    }
    async finish(playerId: string) {
        const data = this.view.data;
        if (!data || this.hasUnsaved(playerId) || this.view.finishing) return;
        const seat = data.session.participantIds.indexOf(playerId);
        if (seat < 0) return;
        const generation = this.generation;
        this.publish({ finishing: playerId, error: null });
        try {
            await this.repository.finishAssessment(this.id, playerId, data.session.assessments[seat].revision);
            const fresh = await this.repository.getAssessmentSnapshot(this.id);
            if (generation === this.generation) this.merge(fresh);
        } catch (error) { if (generation === this.generation) this.publish({ error: assessmentError(error) }); }
        finally { if (generation === this.generation) this.publish({ finishing: null }); }
    }
}
