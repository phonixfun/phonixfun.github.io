import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { repository } from "../storage/repository";
import { AssessmentController, gradeKey } from "../assessment/controller";
import { AudioAttempt } from "../assessment/AudioAttempt";
import { ExportPanel } from "../assessment/ExportPanel";
import { Score } from "../session/model";
import styles from "../styles/Assessment.module.css";

export function SessionReview({ id, onBack, onResume }: { id: string; onBack: () => void; onResume: () => void }) {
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
        if (!unsaved || window.confirm("Muat ulang dan buang perubahan nilai yang belum tersimpan? Nilai tersimpan tetap ada.")) void controller.load();
    }
    return <section className={styles.screen} aria-labelledby="assessment-title">
        <div className={styles.actions}><button disabled={unsaved || !!view.finishing} onClick={onBack}>Menu utama</button><button disabled={pending || !!view.finishing} onClick={reload}>Muat ulang data tersimpan</button></div>
        <h1 id="assessment-title">Penilaian guru</h1>
        {view.error && <p role="alert">{view.error}</p>}
        {view.loading && <p role="status">Memuat penilaian…</p>}
        {session && data && player && <>
            <p>{session.status === "assessment" || session.status === "complete" ? "Semua kata telah direkam oleh kedua pemain." : "Draf sesi belum selesai. Nilai dapat disimpan sekarang; selesaikan rekaman sebelum menyelesaikan penilaian."}</p>
            {session.board.phase.kind === "finished" && <p>Hasil papan: {session.board.phase.result.scores.join(" – ")} · {session.board.phase.result.winner === "draw" ? "Seri" : `${data.participants[session.board.phase.result.winner].name} menang`}. Nilai pelafalan dihitung terpisah.</p>}
            {session.status !== "assessment" && session.status !== "complete" && <button disabled={unsaved || !!view.finishing} onClick={onResume}>Lanjutkan sesi</button>}
            <div className={styles.rubric} id="rubric"><strong>Pedoman nilai</strong><ul><li>0 = salah atau tidak ada respons.</li><li>1 = sebagian benar, misalnya bunyi awal benar tetapi vokal salah.</li><li>2 = benar.</li></ul></div>
            <nav className={styles.players} aria-label="Pilih pemain untuk dinilai">{data.participants.map(p => <button key={p.id} aria-pressed={seat === p.seat} onClick={() => setSeat(p.seat)}>
                Pemain {p.seat + 1}: {p.name} · {session.assessments[p.seat].status === "completed" && !controller.hasUnsaved(p.id) ? "Selesai" : "Draf"}
            </button>)}</nav>
            <section key={player.id} aria-label={`Penilaian ${player.name}`}>
                <h2>{player.name} · Pemain {player.seat + 1}</h2>
                <p>{player.schoolName} · Kelas {player.gradeLevel} · Tema {session.themeId} · <time dateTime={session.createdAt}>{new Date(session.createdAt).toLocaleString("id-ID")}</time></p>
                <p>{session.completedItems[seat].length}/{items.length} kata direkam · {graded}/{items.length} kata dinilai · {complete ? "Total" : "Total sementara"}: {total}/{2 * items.length}</p>
                {complete && <p role="status">Penilaian tersimpan · revisi {session.assessments[seat].revision}. Mengubah nilai membuka draf baru.</p>}
                <p className={styles.scrollHint}>Geser tabel ke samping untuk melihat semua kolom.</p>
                <div className={styles.tableScroll} tabIndex={0} role="region" aria-label={`Tabel nilai ${player.name}`}><table><caption>Nilai pelafalan {player.name}</caption><thead><tr><th scope="col">Kata / kalimat</th><th scope="col">Rekaman</th><th scope="col">Nilai</th></tr></thead><tbody>{items.map(item => {
                    const key = gradeKey(player.id, item.id), cell = view.cells[key], attempts = attemptsByItem.get(key) ?? [];
                    return <tr key={item.id}><th scope="row">{item.text}<small>Durasi: {item.durationSeconds} dtk</small></th>
                        <td>{attempts.length ? attempts.map((attempt, index) => <AudioAttempt key={attempt.id} attempt={attempt} player={player} index={index + 1} />) : "Belum ada rekaman"}</td>
                        <td><select aria-label={`Nilai ${item.text} — ${player.name}`} aria-describedby="rubric" disabled={!!cell?.conflict || view.finishing === player.id} value={cell?.score ?? ""}
                            onChange={event => controller.edit(player.id, item.id, event.target.value === "" ? null : Number(event.target.value) as Score)}>
                            <option value="">Belum dinilai</option><option value="0">0 — Salah / tidak ada respons</option><option value="1">1 — Sebagian benar</option><option value="2">2 — Benar</option>
                        </select><span className={styles.saveState} role="status">{cell?.state === "pending" ? "Menyimpan…" : cell?.state === "error" ? "Belum tersimpan" : cell?.score === null ? "Belum dinilai" : "Tersimpan"}</span>
                            {cell?.state === "error" && <><p role="alert">{cell.error}</p>{!cell.conflict && <button onClick={() => controller.edit(player.id, item.id, cell.score)}>Coba simpan lagi</button>}</>}
                        </td></tr>;
                })}</tbody></table></div>
                <div className={styles.finish}><button disabled={!canFinish || complete} onClick={() => void controller.finish(player.id)}>{view.finishing === player.id ? "Menyelesaikan…" : complete ? "Penilaian selesai" : "Selesai menilai pemain ini"}</button>
                    {!canFinish && !complete && <p>Lengkapi rekaman dan nilai semua kata, lalu tunggu sampai semua nilai tersimpan.</p>}</div>
                <ExportPanel key={`${player.id}:${session.assessments[seat].revision}`} sessionId={id} playerId={player.id} completed={complete} disabled={controller.hasUnsaved(player.id) || !!view.finishing} />
            </section>
        </>}
    </section>;
}
