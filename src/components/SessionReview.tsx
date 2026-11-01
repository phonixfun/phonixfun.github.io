import { useText } from "../contexts/LangContext";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { repository } from "../storage/repository";
import { AssessmentController, gradeKey } from "../assessment/controller";
import { AudioAttempt } from "../assessment/AudioAttempt";
import { ExportPanel } from "../assessment/ExportPanel";
import { Score } from "../session/model";
import styles from "../styles/Assessment.module.css";

export function SessionReview({ id, onBack, onResume }: { id: string; onBack: () => void; onResume: () => void }) {
    const t = useText();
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
        if (!unsaved || window.confirm(t("Muat ulang dan buang perubahan nilai yang belum tersimpan? Nilai tersimpan tetap ada."))) void controller.load();
    }
    return <section className={styles.screen} aria-labelledby="assessment-title">
        <div className={styles.actions}><button disabled={unsaved || !!view.finishing} onClick={onBack}>{t("Menu utama")}</button><button disabled={pending || !!view.finishing} onClick={reload}>{t("Muat ulang data tersimpan")}</button></div>
        <h1 id="assessment-title">{t("Penilaian guru")}</h1>
        {view.error && <p role="alert">{view.error}</p>}
        {view.loading && <p role="status">{t("Memuat penilaian…")}</p>}
        {session && data && player && <>
            <p>{session.status === "assessment" || session.status === "complete" ? t("Semua kata telah direkam oleh kedua pemain.") : t("Draf sesi belum selesai. Nilai dapat disimpan sekarang; selesaikan rekaman sebelum menyelesaikan penilaian.")}</p>
            {session.board.phase.kind === "finished" && <p>{t("Hasil papan:")}{" "}{session.board.phase.result.scores.join(" – ")} · {session.board.phase.result.winner === "draw" ? t("Seri") : t("{value1} menang", { value1: data.participants[session.board.phase.result.winner].name })}{t(". Nilai pelafalan dihitung terpisah.")}</p>}
            {session.status !== "assessment" && session.status !== "complete" && <button disabled={unsaved || !!view.finishing} onClick={onResume}>{t("Lanjutkan sesi")}</button>}
            <div className={styles.rubric} id="rubric"><strong>{t("Pedoman nilai")}</strong><ul><li>{t("0 = salah atau tidak ada respons.")}</li><li>{t("1 = sebagian benar, misalnya bunyi awal benar tetapi vokal salah.")}</li><li>{t("2 = benar.")}</li></ul></div>
            <nav className={styles.players} aria-label={t("Pilih pemain untuk dinilai")}>{data.participants.map(p => <button key={p.id} aria-pressed={seat === p.seat} onClick={() => setSeat(p.seat)}>{t("Pemain")}{" "}{p.seat + 1}: {p.name} · {session.assessments[p.seat].status === "completed" && !controller.hasUnsaved(p.id) ? t("Selesai") : t("Draf")}
            </button>)}</nav>
            <section key={player.id} aria-label={t("Penilaian {value1}", { value1: player.name })}>
                <h2>{player.name}{" "}{t("· Pemain")}{" "}{player.seat + 1}</h2>
                <p>{player.schoolName}{" "}{t("· Kelas")}{" "}{player.gradeLevel}{" "}{t("· Tema")}{" "}{session.themeId} · <time dateTime={session.createdAt}>{new Date(session.createdAt).toLocaleString("id-ID")}</time></p>
                <p>{session.completedItems[seat].length}/{items.length}{" "}{t("kata direkam ·")}{" "}{graded}/{items.length}{" "}{t("kata dinilai ·")}{" "}{complete ? t("Total") : t("Total sementara")}: {total}/{2 * items.length}</p>
                {complete && <p role="status">{t("Penilaian tersimpan · revisi")}{" "}{session.assessments[seat].revision}{t(". Mengubah nilai membuka draf baru.")}</p>}
                <p className={styles.scrollHint}>{t("Geser tabel ke samping untuk melihat semua kolom.")}</p>
                <div className={styles.tableScroll} tabIndex={0} role="region" aria-label={t("Tabel nilai {value1}", { value1: player.name })}><table><caption>{t("Nilai pelafalan")}{" "}{player.name}</caption><thead><tr><th scope="col">{t("Kata / kalimat")}</th><th scope="col">{t("Rekaman")}</th><th scope="col">{t("Nilai")}</th></tr></thead><tbody>{items.map(item => {
                    const key = gradeKey(player.id, item.id), cell = view.cells[key], attempts = attemptsByItem.get(key) ?? [];
                    return <tr key={item.id}><th scope="row">{item.text}<small>{t("Durasi:")}{" "}{item.durationSeconds}{" "}{t("dtk")}</small></th>
                        <td>{attempts.length ? attempts.map((attempt, index) => <AudioAttempt key={attempt.id} attempt={attempt} player={player} index={index + 1} />) : t("Belum ada rekaman")}</td>
                        <td><select aria-label={t("Nilai {value1} — {value2}", { value1: item.text, value2: player.name })} aria-describedby="rubric" disabled={!!cell?.conflict || view.finishing === player.id} value={cell?.score ?? ""}
                            onChange={event => controller.edit(player.id, item.id, event.target.value === "" ? null : Number(event.target.value) as Score)}>
                            <option value="">{t("Belum dinilai")}</option><option value="0">{t("0 — Salah / tidak ada respons")}</option><option value="1">{t("1 — Sebagian benar")}</option><option value="2">{t("2 — Benar")}</option>
                        </select><span className={styles.saveState} role="status">{cell?.state === "pending" ? t("Menyimpan…") : cell?.state === "error" ? t("Belum tersimpan") : cell?.score === null ? t("Belum dinilai") : t("Tersimpan")}</span>
                            {cell?.state === "error" && <><p role="alert">{cell.error}</p>{!cell.conflict && <button onClick={() => controller.edit(player.id, item.id, cell.score)}>{t("Coba simpan lagi")}</button>}</>}
                        </td></tr>;
                })}</tbody></table></div>
                <div className={styles.finish}><button disabled={!canFinish || complete} onClick={() => void controller.finish(player.id)}>{view.finishing === player.id ? t("Menyelesaikan…") : complete ? t("Penilaian selesai") : t("Selesai menilai pemain ini")}</button>
                    {!canFinish && !complete && <p>{t("Lengkapi rekaman dan nilai semua kata, lalu tunggu sampai semua nilai tersimpan.")}</p>}</div>
                <ExportPanel key={`${player.id}:${session.assessments[seat].revision}`} sessionId={id} playerId={player.id} completed={complete} disabled={controller.hasUnsaved(player.id) || !!view.finishing} />
            </section>
        </>}
    </section>;
}
