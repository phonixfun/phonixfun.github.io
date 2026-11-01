import { text as t } from "../data/messages";
import { Pair, Seat } from "../game/model";
import { LocalRepository, StorageError } from "../storage/repository";
import { Participant, Prompt, Session } from "./model";

export interface SessionView { session: Session | null; participants: Pair<Participant> | null; prompt: Prompt | null; busy: boolean; paused: boolean; error: string | null }
export const emptyView = (): SessionView => ({ session: null, participants: null, prompt: null, busy: false, paused: false, error: null });
type Input = Parameters<LocalRepository["advance"]>[2];
export function localError(error: unknown): string {
    if (error instanceof StorageError) {
        if (error.code === "quota") return t("Penyimpanan penuh. Kosongkan ruang perangkat, lalu coba simpan lagi.");
        if (error.code === "blocked") return t("Tutup tab Phonix Fun lainnya, lalu coba lagi.");
        if (error.code === "conflict") return t("Sesi berubah di tab lain. Muat ulang sesi sebelum melanjutkan.");
    }
    return t("Data belum berhasil dimuat atau disimpan. Coba lagi; rekaman yang sudah tersimpan tetap aman.");
}

/** Serializes input. Async work from a closed session cannot publish into another one. */
export class SessionController {
    private generation = 0;
    private view: SessionView = emptyView();
    private listeners = new Set<() => void>();
    constructor(private readonly repository: LocalRepository) {}
    getSnapshot = () => this.view;
    subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
    private publish(change: Partial<SessionView>) { this.view = { ...this.view, ...change }; this.listeners.forEach(listener => listener()); }
    async open(id: string): Promise<boolean> {
        const generation = ++this.generation;
        this.publish({ ...emptyView(), busy: true });
        try {
            const bundle = await this.repository.getSession(id);
            if (!bundle) throw new StorageError("missing", "Session not found.");
            let session = bundle.session;
            const interruptedAnimation = session.board.phase.kind === "animating" ? session.board.phase.operationId : null;
            for (const event of session.pendingCompletions) session = await this.repository.advance(id, session.revision, { type: "recording-saved", attemptId: event.attemptId });
            if (interruptedAnimation) session = await this.repository.advance(id, session.revision, { type: "animation-completed", operationId: interruptedAnimation });
            session = await this.repository.advance(id, session.revision, { type: "recover" });
            const prompt = session.currentPromptId ? await this.repository.getPrompt(session.currentPromptId) : null;
            if (session.currentPromptId && !prompt) throw new StorageError("missing", "Prompt not found.");
            if (generation !== this.generation) return false;
            this.publish({ session, participants: bundle.participants, prompt, busy: false });
            return true;
        } catch (error) {
            if (generation === this.generation) this.publish({ busy: false, error: localError(error) });
            return false;
        }
    }
    async dispatch(action: Input): Promise<void> {
        const current = this.view.session, generation = this.generation;
        if (!current || this.view.busy || this.view.paused || this.view.error) return;
        this.publish({ busy: true });
        try {
            const session = await this.repository.advance(current.id, current.revision, action);
            const prompt = session.currentPromptId ? await this.repository.getPrompt(session.currentPromptId) : null;
            if (generation === this.generation) this.publish({ session, prompt, busy: false });
        } catch (error) { if (generation === this.generation) this.publish({ busy: false, error: localError(error) }); }
    }
    select(seat: Seat, pit: number) {
        const board = this.view.session?.board;
        return this.dispatch(board?.phase.kind === "selected" && board.phase.pit === pit && board.activePlayer === seat ? { type: "confirm", seat } : { type: "select", seat, pit });
    }
    animationCompleted = (sessionId: string, operationId: string) => {
        if (this.view.session?.id === sessionId) void this.dispatch({ type: "animation-completed", operationId });
    };
    async recordingSaved(sessionId: string): Promise<void> {
        const generation = this.generation;
        if (this.view.session?.id !== sessionId) return;
        this.publish({ busy: true });
        try {
            const bundle = await this.repository.getSession(sessionId);
            if (!bundle) throw new StorageError("missing", "Session not found.");
            let session = bundle.session;
            for (const event of session.pendingCompletions) session = await this.repository.advance(sessionId, session.revision, { type: "recording-saved", attemptId: event.attemptId });
            const prompt = session.currentPromptId ? await this.repository.getPrompt(session.currentPromptId) : null;
            if (generation === this.generation) this.publish({ session, prompt, busy: false });
        } catch (error) { if (generation === this.generation) this.publish({ busy: false, error: localError(error) }); }
    }
    pause = () => this.publish({ paused: true });
    resume = () => this.publish({ paused: false });
    leave = () => { ++this.generation; this.publish(emptyView()); };
}
