import { FormEvent, useContext, useEffect, useRef, useState } from "react";
import { LangContext } from "@contexts/LangContext";
import { assetPath } from "@utils/Config";
import { Pair } from "../game/model";
import { createSession, PlayerInput, PLAYER_FIELD_LIMITS, SessionBundle } from "../session/model";
import { loadVocabulary, ThemeId, VocabularyCatalog } from "../session/vocabulary";
import { repository, requestPersistentStorage, StorageError } from "../storage/repository";
import styles from "@styles/Registration.module.css";

const emptyPlayer = (): PlayerInput => ({ name: "", schoolName: "", gradeLevel: "" });
export interface RegistrationProps {
    theme: ThemeId;
    onBack: () => void;
    onComplete: (bundle: SessionBundle) => void;
}

export function Registration({ theme, onBack, onComplete }: RegistrationProps) {
    const { lang: { translation: { registration: text } } } = useContext(LangContext);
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
            .catch(() => { if (active) setLoadErrors(current => ({ ...current, vocabulary: text.vocabularyError })); });
        repository.getLastRegistration().then(last => {
            if (!active) return;
            if (last) setPlayers(last.participants.map(({ name, schoolName, gradeLevel }) => ({ name, schoolName, gradeLevel })) as Pair<PlayerInput>);
            setStorageReady(true);
        }).catch(() => { if (active) setLoadErrors(current => ({ ...current, storage: text.storageError })); });
        return () => { active = false; mounted.current = false; controller.abort(); };
    }, [theme, retry, text.vocabularyError, text.storageError]);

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
            if (mounted.current) setError(failure instanceof StorageError && failure.code === "quota" ? text.storageFull : text.saveError);
        } finally {
            busy.current = false;
            if (mounted.current) setSaving(false);
        }
    }

    return <section className={styles.screen} aria-labelledby="registration-title">
        <div className={styles.header}>
            <button type="button" onClick={onBack} disabled={saving}>{text.back}</button>
            <div><h1 id="registration-title">{text.title}</h1><p>{text.description}</p></div>
        </div>
        {!catalog && !loadErrors.vocabulary && <p role="status">{text.loadingVocabulary}</p>}
        {!storageReady && !loadErrors.storage && <p role="status">{text.loadingStorage}</p>}
        {(error || loadErrors.vocabulary || loadErrors.storage) && <div className={styles.error} role="alert">{error && <p>{error}</p>}{loadErrors.vocabulary && <p>{loadErrors.vocabulary}</p>}{loadErrors.storage && <p>{loadErrors.storage}</p>}{!ready && <button type="button" onClick={() => setRetry(value => value + 1)}>{text.retry}</button>}</div>}
        <form onSubmit={submit}>
            <div className={styles.players}>
                {([0, 1] as const).map(seat => <fieldset key={seat} disabled={!ready || saving}>
                    <legend>{seat === 0 ? text.playerOne : text.playerTwo}</legend>
                    <p className={styles.seat}>{seat === 0 ? text.seatOne : text.seatTwo}</p>
                    {(Object.keys(PLAYER_FIELD_LIMITS) as (keyof PlayerInput)[]).map(field => <label key={field} htmlFor={`player-${seat}-${field}`}>
                        {text[field]}
                        <input id={`player-${seat}-${field}`} name={`player-${seat}-${field}`} required maxLength={PLAYER_FIELD_LIMITS[field]}
                            autoComplete="off" value={players[seat][field]} onChange={event => updatePlayer(seat, field, event.target.value)} />
                    </label>)}
                    {seat === 1 && <button className={styles.copy} type="button" onClick={() => setPlayers(current => [current[0], { ...current[1], schoolName: current[0].schoolName, gradeLevel: current[0].gradeLevel }])}>{text.copySchool}</button>}
                </fieldset>)}
            </div>
            <div className={styles.footer}>
                <p>{text.localNotice}</p>
                <button className={styles.primary} type="submit" disabled={!ready || saving || players.some(p => Object.values(p).some(value => !value.trim()))}>
                    {saving ? text.saving : text.start}
                </button>
            </div>
        </form>
    </section>;
}
