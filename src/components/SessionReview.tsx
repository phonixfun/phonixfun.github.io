import { useDateTime, useText } from "../contexts/LangContext";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { repository } from "../storage/repository";
import { AssessmentController, gradeKey } from "../assessment/controller";
import { AudioAttempt } from "../assessment/AudioAttempt";
import { ExportPanel } from "../assessment/ExportPanel";
import { Score } from "../session/model";
import styles from "../styles/Assessment.module.css";

export function SessionReview({ id, onBack, onResume }: { id: string; onBack: () => void; onResume: () => void }) {
    const t = useText(), dateTime = useDateTime();
    const controller = useMemo(() => new AssessmentController(repository, id), [id]);
    const view = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
    const [seat, setSeat] = useState(0);
    useEffect(() => { void controller.load(); return () => controller.dispose(); }, [controller]);
    const unsaved = controller.hasUnsaved(), pending = Object.values(view.cells).some(cell => cell.state === "pending");
    useEffect(() => {
        const warn = (event: BeforeUnloadEvent) => { if (controller.hasUnsaved()) { event.preventDefault(); event.returnValue = ""; } };
        window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn);
    }, [controller]);
    const data = view.data, session = data?.session, player = data?.participants[seat];
    const attemptsByItem = useMemo(() => {
        const groups = new Map<string, NonNullable<typeof data>["attempts"]>();
        for (const attempt of data?.attempts ?? []) { const key = gradeKey(attempt.playerId, attempt.itemId); groups.set(key, [...(groups.get(key) ?? []), attempt]); }
        return groups;
    }, [data]);
    const items = session?.vocabulary ?? [], cells = items.map(item => player && view.cells[gradeKey(player.id, item.id)]);
    const graded = cells.filter(cell => cell && cell.score !== null).length;
    const total = cells.reduce((sum, cell) => sum + (cell?.score ?? 0), 0);
    const complete = !!session && session.assessments[seat].status === "completed" && !!player && !controller.hasUnsaved(player.id);
    const canFinish = !!session && graded === items.length && session.completedItems[seat].length === items.length && !!player && !controller.hasUnsaved(player.id) && !view.finishing;
    function reload() {
        if (!unsaved || window.confirm(t("assessment.discardPrompt"))) void controller.load();
    }
    return <section className={styles.screen} aria-labelledby="assessment-title">
        <div className={styles.actions}><button disabled={unsaved || !!view.finishing} onClick={onBack}>{t("common.mainMenu")}</button><button disabled={pending || !!view.finishing} onClick={reload}>{t("assessment.reload")}</button></div>
        <h1 id="assessment-title">{t("assessment.title")}</h1>
        {view.error && <p role="alert">{view.error}</p>}
        {view.loading && <p role="status">{t("loading.assessment")}</p>}
        {session && data && player && <>
            <p>{session.status === "assessment" || session.status === "complete" ? t("assessment.coverageComplete") : t("assessment.unfinishedSession")}</p>
            {session.board.phase.kind === "finished" && <p>{t("assessment.boardResult", { scores: session.board.phase.result.scores.join(" – "), result: session.board.phase.result.winner === "draw" ? t("game.draw") : t("game.winner", { name: data.participants[session.board.phase.result.winner].name }) })}</p>}
            {session.status !== "assessment" && session.status !== "complete" && <button disabled={unsaved || !!view.finishing} onClick={onResume}>{t("history.resume")}</button>}
            <div className={styles.rubric} id="rubric"><strong>{t("assessment.rubric")}</strong><ul><li>{t("assessment.rubricIncorrect")}</li><li>{t("assessment.rubricPartial")}</li><li>{t("assessment.rubricCorrect")}</li></ul></div>
            <nav className={styles.players} aria-label={t("assessment.choosePlayer")}>{data.participants.map(p => <button key={p.id} aria-pressed={seat === p.seat} onClick={() => setSeat(p.seat)}>{t("assessment.playerTab", { playerNumber: p.seat + 1, playerName: p.name, status: session.assessments[p.seat].status === "completed" && !controller.hasUnsaved(p.id) ? t("common.done") : t("common.draft") })}
            </button>)}</nav>
            <section key={player.id} aria-label={t("assessment.playerLabel", { playerName: player.name })}>
                <h2>{t("common.playerSeat", { playerName: player.name, playerNumber: player.seat + 1 })}</h2>
                <p>{t("assessment.playerDetails", { schoolName: player.schoolName, gradeLevel: player.gradeLevel, theme: session.themeId })} · <time dateTime={session.createdAt}>{dateTime(session.createdAt)}</time></p>
                <p>{t(complete ? "assessment.progressFinal" : "assessment.progressDraft", { recorded: session.completedItems[seat].length, words: items.length, graded, score: total, maxScore: 2 * items.length })}</p>
                {complete && <p role="status">{t("assessment.savedNotice", { revision: session.assessments[seat].revision })}</p>}
                <p className={styles.scrollHint}>{t("assessment.scrollHint")}</p>
                <div className={styles.tableScroll} tabIndex={0} role="region" aria-label={t("assessment.tableLabel", { playerName: player.name })}><table><caption>{t("assessment.caption", { playerName: player.name })}</caption><thead><tr><th scope="col">{t("assessment.wordColumn")}</th><th scope="col">{t("common.recordings")}</th><th scope="col">{t("assessment.scoreColumn")}</th></tr></thead><tbody>{items.map(item => {
                    const key = gradeKey(player.id, item.id), cell = view.cells[key], attempts = attemptsByItem.get(key) ?? [];
                    return <tr key={item.id}><th scope="row">{item.text}<small>{t("common.duration", { seconds: item.durationSeconds })}</small></th>
                        <td>{attempts.length ? attempts.map((attempt, index) => <AudioAttempt key={attempt.id} attempt={attempt} player={player} index={index + 1} />) : t("assessment.noRecordings")}</td>
                        <td><select aria-label={t("assessment.scoreLabel", { word: item.text, playerName: player.name })} aria-describedby="rubric" disabled={!!cell?.conflict || view.finishing === player.id} value={cell?.score ?? ""}
                            onChange={event => controller.edit(player.id, item.id, event.target.value === "" ? null : Number(event.target.value) as Score)}>
                            <option value="">{t("assessment.ungraded")}</option><option value="0">{t("assessment.scoreIncorrect")}</option><option value="1">{t("assessment.scorePartial")}</option><option value="2">{t("assessment.scoreCorrect")}</option>
                        </select><span className={styles.saveState} role="status">{cell?.state === "pending" ? t("common.saving") : cell?.state === "error" ? t("common.unsaved") : cell?.score === null ? t("assessment.ungraded") : t("common.saved")}</span>
                            {cell?.state === "error" && <><p role="alert">{cell.error}</p>{!cell.conflict && <button onClick={() => controller.edit(player.id, item.id, cell.score)}>{t("common.retrySave")}</button>}</>}
                        </td></tr>;
                })}</tbody></table></div>
                <div className={styles.finish}><button disabled={!canFinish || complete} onClick={() => void controller.finish(player.id)}>{view.finishing === player.id ? t("assessment.finishing") : complete ? t("assessment.complete") : t("assessment.finish")}</button>
                    {!canFinish && !complete && <p>{t("assessment.finishHint")}</p>}</div>
                <ExportPanel key={`${player.id}:${session.assessments[seat].revision}`} sessionId={id} playerId={player.id} completed={complete} disabled={controller.hasUnsaved(player.id) || !!view.finishing} />
            </section>
        </>}
    </section>;
}
