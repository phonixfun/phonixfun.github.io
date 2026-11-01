import { useText } from "../contexts/LangContext";
import { Dialog } from "../components/Dialog";
import { useEffect, useRef, useState } from "react";
import { SessionBundle } from "../session/model";
import { repository } from "../storage/repository";
import { assessmentError } from "./controller";
import styles from "../styles/Assessment.module.css";

export function SavedSessions({ onBack, onResume, onReview }: { onBack: () => void; onResume: (id: string) => void; onReview: (id: string) => void }) {
    const t = useText();
    const [sessions, setSessions] = useState<SessionBundle[] | null>(null), [error, setError] = useState("");
    const [retry, setRetry] = useState(0), [query, setQuery] = useState(""), [deleting, setDeleting] = useState<SessionBundle | null>(null);
    useEffect(() => {
        let active = true; setError(""); setSessions(null);
        repository.listSessions().then(result => { if (active) setSessions(result); }).catch(failure => { if (active) setError(assessmentError(failure)); });
        return () => { active = false; };
    }, [retry]);
    const filtered = sessions?.filter(bundle => bundle.participants.some(p => `${p.name} ${p.schoolName} ${p.gradeLevel}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));
    return <section className={styles.screen} aria-labelledby="saved-title">
        <div className={styles.actions}><button onClick={onBack}>{t("Kembali")}</button><button onClick={() => setRetry(value => value + 1)}>{t("Muat ulang sesi")}</button></div>
        <h1 id="saved-title">{t("Sesi & penilaian tersimpan")}</h1>
        <label className={styles.search}>{t("Cari nama, sekolah, atau kelas")}<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
        {error && <p role="alert">{error}</p>}
        {!sessions && !error && <p role="status">{t("Memuat sesi…")}</p>}
        {filtered && <ul className={styles.history}>{filtered.map(bundle => {
            const { session, participants } = bundle;
            return <li key={session.id}><h2>{participants.map(p => p.name).join(" · ")}</h2>
                <time dateTime={session.createdAt}>{new Date(session.createdAt).toLocaleString("id-ID")}</time><p>{t("Tema")}{" "}{session.themeId} · {session.vocabulary.length}{" "}{t("kata")}</p>
                {participants.map(p => <p key={p.id}>{t("Pemain")}{" "}{p.seat + 1}: {p.name} — {p.schoolName}{t(", Kelas")}{" "}{p.gradeLevel}<br />{t("Rekaman")}{" "}{session.completedItems[p.seat].length}/{session.vocabulary.length}{" "}{t("· Penilaian")}{" "}{session.assessments[p.seat].status === "completed" ? t("selesai") : t("draf")}{" "}{t("· revisi")}{" "}{session.assessments[p.seat].revision}</p>)}
                <div className={styles.actions}>{session.status !== "assessment" && session.status !== "complete" && <button onClick={() => onResume(session.id)}>{t("Lanjutkan sesi")}</button>}
                    <button onClick={() => onReview(session.id)}>{t("Buka penilaian & rekaman")}</button><button className={styles.danger} onClick={() => setDeleting(bundle)}>{t("Hapus sesi")}</button></div>
            </li>;
        })}</ul>}
        {filtered?.length === 0 && <p>{sessions?.length ? t("Tidak ada sesi yang cocok.") : t("Belum ada sesi tersimpan.")}</p>}
        {deleting && <DeleteDialog bundle={deleting} onCancel={() => setDeleting(null)} onDeleted={() => { setDeleting(null); setRetry(value => value + 1); }} />}
    </section>;
}
function DeleteDialog({ bundle, onCancel, onDeleted }: { bundle: SessionBundle; onCancel: () => void; onDeleted: () => void }) {
    const t = useText();
    const working = useRef(false), active = useRef(true);
    const [busy, setBusy] = useState(false), [error, setError] = useState("");
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    async function remove() {
        if (working.current) return; working.current = true; setBusy(true); setError("");
        try { await repository.deleteSession(bundle.session.id, bundle.session.revision); if (active.current) onDeleted(); }
        catch (failure) { if (active.current) setError(assessmentError(failure)); }
        finally { working.current = false; if (active.current) setBusy(false); }
    }
    return <Dialog className={styles.qrDialog} aria-labelledby="delete-title" busy={busy} onDismiss={onCancel}>
        <h2 id="delete-title">{t("Hapus sesi ini?")}</h2><p>{bundle.participants.map(p => p.name).join(" · ")}<br />{new Date(bundle.session.createdAt).toLocaleString("id-ID")}</p>
        <p>{t("Semua rekaman dan nilai kedua pemain dalam sesi ini akan dihapus dari perangkat. Penghapusan tidak dapat dibatalkan. Ekspor paket audio terlebih dahulu jika masih diperlukan.")}</p>
        {error && <p role="alert">{error}</p>}<div className={styles.actions}><button disabled={busy} autoFocus onClick={onCancel}>{t("Batal")}</button><button disabled={busy} onClick={() => void remove()}>{busy ? t("Menghapus…") : t("Hapus sesi dan semua rekamannya")}</button></div>
    </Dialog>;
}
