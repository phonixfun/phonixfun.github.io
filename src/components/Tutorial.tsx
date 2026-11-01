import { useState } from "react";
import { useText } from "../contexts/LangContext";
import { playerSteps, rubric, teacherDetails, teacherSteps } from "../data/guide";
import { GuideIllustration, GuideSymbol } from "./tutorial/GuideIllustration";
import styles from "../styles/Tutorial.module.css";

export function Tutorial({ onBack }: { onBack: () => void }) {
    const t = useText();
    const [step, setStep] = useState(0);
    const current = playerSteps[step];
    function changeStep(next: number) {
        setStep(next);
    }
    return <section className={styles.screen} aria-labelledby="guide-title">
        <div className={styles.content}>
            <header className={styles.header}>
                <button onClick={onBack} className={styles.back}><span aria-hidden="true">←</span> {t("Kembali")}</button>
                <a href="#guide-teacher">{t("Untuk guru")} <span aria-hidden="true">↓</span></a>
            </header>
            <div className={styles.intro}>
                <p className={styles.eyebrow}>Phonix Fun</p>
                <h1 id="guide-title">{t("Ayo, main bersama!")}</h1>
            </div>
            <section id="guide-player" className={styles.player} aria-label={t("Cara bermain untuk anak")}>
                <nav className={styles.steps} aria-label={t("Langkah bermain")}>
                    {playerSteps.map((item, i) => <button key={item.id} aria-label={t("Langkah {number}: {title}", { number: i + 1, title: t(item.title) })}
                        aria-current={i === step ? "step" : undefined} aria-controls="guide-card" onClick={() => changeStep(i)}>{i + 1}</button>)}
                </nav>
                <article id="guide-card" className={styles.card} aria-labelledby="step-title">
                    <div className={styles.picture}><GuideIllustration step={current.id} label={t(current.imageLabel)} /></div>
                    <div className={styles.caption} aria-live="polite" aria-atomic="true">
                        <p className={styles.stepCount}>{t("{number} dari {total}", { number: step + 1, total: playerSteps.length })}</p>
                        <h2 id="step-title">{t(current.title)}</h2>
                        <p>{t(current.caption)}</p>
                        {current.id === "record" && <span className={styles.tip}>{t("Mikrofon belum siap? Minta bantuan guru.")}</span>}
                        {current.id === "choose" && <span className={styles.tip}>{t("Kerangnya berjalan sendiri. Tunggu, ya!")}</span>}
                    </div>
                </article>
                <div className={styles.pager}>
                    <button disabled={step === 0} onClick={() => changeStep(step - 1)}><span aria-hidden="true">←</span> {t("Sebelumnya")}</button>
                    {step < playerSteps.length - 1
                        ? <button className={styles.next} onClick={() => changeStep(step + 1)}>{t("Lanjut")} <span aria-hidden="true">→</span></button>
                        : <button className={styles.next} onClick={onBack}>{t("Siap bermain!")} <span aria-hidden="true">✓</span></button>}
                </div>
            </section>

            <section id="guide-teacher" className={styles.teacher} aria-labelledby="teacher-title">
                <div className={styles.teacherHeading}><h2 id="teacher-title">{t("Untuk guru")}</h2><a href="#guide-player">{t("Kembali ke gambar")} ↑</a></div>
                <ol className={styles.teacherSteps}>{teacherSteps.map((item, i) => <li key={item.title}>
                    <div className={styles.teacherIcon}><GuideSymbol kind={i === 0 ? "people" : i === 1 ? "listen" : "save"} /><span>{i + 1}</span></div>
                    <h3>{t(item.title)}</h3><p>{t(item.text)}</p>
                </li>)}</ol>
                <div className={styles.rubric} aria-label={t("Pedoman nilai")}>{rubric.map(item => <div key={item.score}>
                    <strong>{item.score}</strong><span>{t(item.label)}{item.detail && <small>{t(item.detail)}</small>}</span>
                </div>)}</div>
                <p className={styles.scoreNote}>{t("Belum dinilai ≠ 0. Guru menilai pelafalan, bukan game.")}</p>
                <div className={styles.details}>{teacherDetails.map(item => <details key={item.title}>
                    <summary>{t(item.title)}</summary><ul>{item.lines.map(line => <li key={line}>{t(line)}</li>)}</ul>
                </details>)}</div>
            </section>
            <footer className={styles.footer}><button onClick={onBack}>{t("Kembali ke menu utama")}</button></footer>
        </div>
    </section>;
}
