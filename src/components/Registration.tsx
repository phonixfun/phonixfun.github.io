import { FormEvent, useEffect, useRef, useState } from "react";
import { useText } from "@contexts/LangContext";
import { assetPath } from "@utils/Config";
import { Pair } from "../game/model";
import { createSession, PlayerInput, PLAYER_FIELD_LIMITS, SessionBundle } from "../session/model";
import { loadVocabulary, ThemeId, VocabularyCatalog } from "../session/vocabulary";
import { repository, requestPersistentStorage, StorageError } from "../storage/repository";
import styles from "@styles/Registration.module.css";

const fieldMessages = {
    name: { label: "registration.name", placeholder: "registration.namePlaceholder" },
    schoolName: { label: "registration.schoolName", placeholder: "registration.schoolPlaceholder" },
    gradeLevel: { label: "registration.gradeLevel", placeholder: "registration.gradePlaceholder" },
} as const;
const emptyPlayer = (): PlayerInput => ({ name: "", schoolName: "", gradeLevel: "" });
export interface RegistrationProps {
    theme: ThemeId;
    onBack: () => void;
    onComplete: (bundle: SessionBundle) => void;
}

export function Registration({ theme, onBack, onComplete }: RegistrationProps) {
    const t = useText();
    const [players, setPlayers] = useState<Pair<PlayerInput>>([emptyPlayer(), emptyPlayer()]);
    const [catalog, setCatalog] = useState<VocabularyCatalog | null>(null);
    const [storageReady, setStorageReady] = useState(false);
    const ready = !!catalog && storageReady;
    const [loadErrors, setLoadErrors] = useState<{ vocabulary?: string; storage?: string }>({});
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [retry, setRetry] = useState(0);
    const busy = useRef(false);
    const mounted = useRef(false);

    useEffect(() => {
        mounted.current = true;
        let active = true;
        const controller = new AbortController();
        setStorageReady(false); setCatalog(null); setError(null); setLoadErrors({});
        loadVocabulary(assetPath("/data/words.json"), controller.signal)
            .then(loaded => { if (active) setCatalog(loaded); })
            .catch(() => { if (active) setLoadErrors(current => ({ ...current, vocabulary: t("registration.vocabularyError") })); });
        repository.initialize().then(() => {
            if (!active) return;
            setStorageReady(true);
        }).catch(() => { if (active) setLoadErrors(current => ({ ...current, storage: t("registration.storageError") })); });
        return () => { active = false; mounted.current = false; controller.abort(); };
    }, [theme, retry, t]);

    function updatePlayer(seat: 0 | 1, field: keyof PlayerInput, value: string) {
        setPlayers(current => current.map((player, index) => index === seat ? { ...player, [field]: value } : player) as Pair<PlayerInput>);
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!ready || !catalog || busy.current) return;
        busy.current = true; setSaving(true); setError(null);
        try {
            const bundle = createSession(catalog, theme, players, { firstPlayer: Math.random() < 0.5 ? 0 : 1 });
            await repository.createSession(bundle);
            void requestPersistentStorage();
            if (mounted.current) onComplete(bundle);
        } catch (failure) {
            if (mounted.current) setError(failure instanceof StorageError && failure.code === "quota" ? t("registration.storageFull") : t("registration.saveError"));
        } finally {
            busy.current = false;
            if (mounted.current) setSaving(false);
        }
    }

    return <section className={styles.screen} aria-labelledby="registration-title">
        <div className={styles.header}>
            <button type="button" onClick={onBack} disabled={saving}>{t("registration.back")}</button>
            <div><h1 id="registration-title">{t("registration.title")}</h1><p>{t("registration.description")}</p></div>
        </div>
        {!catalog && !loadErrors.vocabulary && <p role="status">{t("registration.loadingVocabulary")}</p>}
        {!storageReady && !loadErrors.storage && <p role="status">{t("registration.loadingStorage")}</p>}
        {(error || loadErrors.vocabulary || loadErrors.storage) && <div className={styles.error} role="alert">{error && <p>{error}</p>}{loadErrors.vocabulary && <p>{loadErrors.vocabulary}</p>}{loadErrors.storage && <p>{loadErrors.storage}</p>}{!ready && <button type="button" onClick={() => setRetry(value => value + 1)}>{t("registration.retry")}</button>}</div>}
        <form onSubmit={submit}>
            <div className={styles.players}>
                {([0, 1] as const).map(seat => <fieldset key={seat} disabled={!ready || saving}>
                    <legend>{seat === 0 ? t("registration.playerOne") : t("registration.playerTwo")}</legend>
                    <p className={styles.seat}>{seat === 0 ? t("registration.seatOne") : t("registration.seatTwo")}</p>
                    {(Object.keys(PLAYER_FIELD_LIMITS) as (keyof PlayerInput)[]).map(field => <label key={field} htmlFor={`player-${seat}-${field}`}>
                        {t(fieldMessages[field].label)}
                        <input id={`player-${seat}-${field}`} name={`player-${seat}-${field}`} required maxLength={PLAYER_FIELD_LIMITS[field]}
                            autoComplete="off" placeholder={t(fieldMessages[field].placeholder)} value={players[seat][field]} onChange={event => updatePlayer(seat, field, event.target.value)} />
                    </label>)}
                    {seat === 1 && <button className={styles.copy} type="button" onClick={() => setPlayers(current => [current[0], { ...current[1], schoolName: current[0].schoolName, gradeLevel: current[0].gradeLevel }])}>{t("registration.copySchool")}</button>}
                </fieldset>)}
            </div>
            <div className={styles.footer}>
                <p>{t("registration.localNotice")}</p>
                <button className={styles.primary} type="submit" disabled={!ready || saving || players.some(p => Object.values(p).some(value => !value.trim()))}>
                    {saving ? t("registration.saving") : t("registration.start")}
                </button>
            </div>
        </form>
    </section>;
}
