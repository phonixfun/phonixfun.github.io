import { useText } from "../../contexts/LangContext";
import { GuideStepId } from "../../data/guide";
import styles from "../../styles/Tutorial.module.css";

function Shell({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
    return <g transform={`translate(${x} ${y}) scale(${scale}) rotate(-25)`}>
        <ellipse rx="9" ry="6" fill="#fff3ce" stroke="#a67c50" strokeWidth="1.5" />
        <path d="M-5 0H5" stroke="#bc9865" strokeWidth="1.5" strokeLinecap="round" />
    </g>;
}
function Child({ x, y, shirt, scale = 1, speaking = false }: { x: number; y: number; shirt: string; scale?: number; speaking?: boolean }) {
    return <g transform={`translate(${x} ${y}) scale(${scale})`} stroke="#49362c" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-43 66Q-47 21-13 20H13Q47 21 43 66" fill={shirt} />
        <path d="M-10 17V29Q0 38 10 29V17" fill="#dca476" />
        <circle cx="-32" cy="-5" r="8" fill="#e7b185" /><circle cx="32" cy="-5" r="8" fill="#e7b185" />
        <path d="M-32-22Q0-51 32-22V0Q28 29 0 30Q-28 29-32 0Z" fill="#edba8e" />
        <path d="M-33-9Q-46-48-6-50Q27-57 36-28L31-7L25-25Q8-14-3-29Q-17-14-27-23Z" fill="#49362c" />
        <circle cx="-12" cy="-4" r="2.5" fill="#49362c" stroke="none" /><circle cx="12" cy="-4" r="2.5" fill="#49362c" stroke="none" />
        {speaking ? <ellipse cy="13" rx="7" ry="9" fill="#693b31" /> : <path d="M-9 11Q0 22 9 11" fill="none" />}
        <ellipse cx="-21" cy="7" rx="5" ry="3" fill="#de886b" stroke="none" /><ellipse cx="21" cy="7" rx="5" ry="3" fill="#de886b" stroke="none" />
    </g>;
}
function Board({ highlight = false }: { highlight?: boolean }) {
    return <g>
        <rect x="40" y="87" width="440" height="164" rx="65" fill="#c48e54" stroke="#765134" strokeWidth="4" />
        <rect x="47" y="95" width="426" height="149" rx="60" fill="#ad7744" stroke="#dfb780" strokeWidth="2" />
        {[78, 442].map(x => <ellipse key={x} cx={x} cy="169" rx="23" ry="58" fill="#704c34" stroke="#e0b57c" strokeWidth="2" />)}
        {[135, 203].map(y => Array.from({ length: 7 }, (_, i) => <g key={y + "-" + i}>
            <circle cx={132 + i * 45} cy={y} r="20" fill="#59402f" stroke="#deb781" strokeWidth="2" />
            {Array.from({ length: 7 }, (_, j) => <Shell key={j} x={132 + i * 45 + (j % 3 - 1) * 9} y={y + (Math.floor(j / 3) - 1) * 8} scale={0.45} />)}
        </g>))}
        {highlight && <><circle className={styles.tapRing} cx="267" cy="203" r="26" fill="none" stroke="#fff4a9" strokeWidth="5" />
            <path d="M251 170L247 160M282 170L288 160M267 167V155" stroke="#f6ca53" strokeWidth="4" strokeLinecap="round" /></>}
    </g>;
}
function Speaker({ x, y }: { x: number; y: number }) {
    return <g transform={`translate(${x} ${y})`} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-12-6H-5L5-14V14L-5 6H-12Z" fill="currentColor" stroke="none" />
        <path d="M11-7Q18 0 11 7M17-13Q29 0 17 13" />
    </g>;
}
function Check({ x, y }: { x: number; y: number }) {
    return <path d={`M${x - 8} ${y}l6 7 13-16`} fill="none" stroke="#306c51" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />;
}
export function GuideSymbol({ kind }: { kind: "people" | "listen" | "save" }) {
    return <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        {kind === "people" ? <><circle cx="22" cy="20" r="9" /><circle cx="45" cy="23" r="7" /><path d="M6 53V45a16 16 0 0132 0v8M42 37q15-3 15 12v4" /></>
            : kind === "listen" ? <><path d="M8 35v-7a24 24 0 0148 0v7" /><rect x="6" y="30" width="11" height="20" rx="5" /><rect x="47" y="30" width="11" height="20" rx="5" /><path d="M52 49q0 11-18 9M28 25l12 8-12 8Z" /></>
            : <><path d="M17 5h23l11 11v43H13V5ZM39 6v13h12M22 42l10 10 10-10M32 27v25" /></>}
    </svg>;
}

/** Lightweight vector drawings: no image downloads, Canvas, audio, or recorder side effects. */
export function GuideIllustration({ step, label }: { step: GuideStepId; label: string }) {
    const t = useText();
    return <svg className={styles.illustration} viewBox="0 0 520 330" role="img" aria-label={label} focusable="false">
        <ellipse cx="260" cy="179" rx="230" ry="137" fill="#e4e9cd" />
        <path d="M41 92Q13 64 32 49Q58 55 41 92M470 238Q503 209 509 232Q500 253 470 253" fill="#b4cba0" />
        <path d="M470 68v18M461 77h18M54 260v14M47 267h14" stroke="#c99a41" strokeWidth="3" strokeLinecap="round" />
        {step === "prepare" && <>
            <text x="260" y="34" textAnchor="middle" className={styles.drawingSmall}>{t("guide.example")}</text>
            {[{ x: 66, name: t("guide.firstName"), color: "#eda764" }, { x: 286, name: t("guide.secondName"), color: "#89b6a2" }].map(player => <g key={player.name} transform={`translate(${player.x} 48)`}>
                <rect x="3" y="6" width="174" height="246" rx="22" fill="#cbd4ad" />
                <rect width="174" height="246" rx="22" fill="#fffcf0" stroke="#cdb88d" strokeWidth="2" />
                <path d="M0 22Q0 0 22 0H152Q174 0 174 22V93H0Z" fill={player.color} />
                <Child x={87} y={53} shirt={player.color} scale={0.62} />
                <text x="87" y="127" textAnchor="middle" className={styles.drawingName}>{player.name}</text>
                <path d="M24 143H150" stroke="#dcd8bf" strokeWidth="2" />
                <text x="24" y="171" className={styles.drawingSmall}>{t("common.school")}</text>
                <path d="M24 184H147" stroke="#b1bf9c" strokeWidth="4" strokeLinecap="round" />
                <text x="24" y="216" className={styles.drawingSmall}>{t("common.grade")}</text>
                <path d="M89 213H147" stroke="#b1bf9c" strokeWidth="4" strokeLinecap="round" />
            </g>)}
        </>}
        {step === "seats" && <>
            <text x="83" y="42" className={styles.drawingSmall}>{t("guide.example")}</text>
            <g transform="translate(52 48) scale(.8)"><Board /></g>
            <Child x={265} y={49} shirt="#89b6a2" scale={0.66} />
            <Child x={265} y={279} shirt="#eda764" scale={0.66} />
            <rect x="323" y="26" width="147" height="37" rx="18" fill="#d0dfc7" />
            <text x="396" y="51" textAnchor="middle" className={styles.drawingLabel}>{t("guide.secondName")}</text>
            <path d="M312 49H300M313 279H300" stroke="#7e956c" strokeWidth="3" strokeLinecap="round" />
            <rect x="323" y="259" width="147" height="37" rx="18" fill="#f8d5a4" />
            <text x="396" y="284" textAnchor="middle" className={styles.drawingLabel}>{t("guide.firstName")}</text>
        </>}
        {step === "choose" && <>
            <rect x="164" y="28" width="192" height="38" rx="19" fill="#f7d277" />
            <text x="260" y="54" textAnchor="middle" className={styles.drawingLabel}>{t("guide.yourTurn")}</text>
            <Board highlight />
            <g stroke="#815239" strokeWidth="3" strokeLinejoin="round">
                <path d="M266 293l-24-32q-9-16 3-18q5 0 12 9v-42q0-14 12-14q9 0 9 13v24q11-8 17 4q12-3 16 9q14-2 16 12l-2 35Z" fill="#edba8e" />
                <path d="M267 293h58v24h-58Z" fill="#e8a464" />
            </g>
            <rect x="354" y="270" width="149" height="44" rx="22" fill="#30674e" />
            <text x="428" y="299" textAnchor="middle" className={styles.drawingButton}>{t("common.confirm")}</text>
        </>}
        {step === "listen" && <>
            <Child x={122} y={174} shirt="#eda764" scale={1.55} />
            <path d="M61 173V151Q61 87 122 87Q184 87 184 151V173" fill="none" stroke="#426e58" strokeWidth="12" strokeLinecap="round" />
            <rect x="52" y="153" width="21" height="41" rx="10" fill="#426e58" /><rect x="173" y="153" width="21" height="41" rx="10" fill="#426e58" />
            <path d="M241 63H445Q467 63 467 85V175Q467 197 445 197H260L226 216L234 187Q219 181 219 164V85Q219 63 241 63Z" fill="#fffdf2" stroke="#cdb88d" strokeWidth="2" />
            <text x="343" y="103" textAnchor="middle" className={styles.drawingSmall}>{t("guide.exampleWordLabel")}</text>
            <text x="343" y="158" textAnchor="middle" className={styles.word}>{t("guide.exampleWord")}</text>
            <rect x="223" y="237" width="264" height="50" rx="25" fill="#30674e" />
            <g color="#ffedb5"><Speaker x={252} y={262} /></g>
            <text x="374" y="269" textAnchor="middle" className={styles.drawingButton}>{t("recording.listenExample")}</text>
        </>}
        {step === "record" && <>
            <Child x={119} y={185} shirt="#eda764" scale={1.5} speaking />
            <path d="M178 166Q194 177 178 188M192 155Q221 177 192 199" fill="none" stroke="#c78f45" strokeWidth="4" strokeLinecap="round" />
            <rect x="226" y="39" width="260" height="66" rx="23" fill="#fffcf1" stroke="#cdb88d" strokeWidth="2" />
            <text x="356" y="83" textAnchor="middle" className={styles.word}>{t("guide.exampleWord")}</text>
            {[3, 2, 1].map((n, i) => <g key={n}><circle cx={267 + i * 83} cy="159" r="30" fill={n === 3 ? "#f3ce72" : "#fffcf0"} stroke="#cdb88d" strokeWidth="2" />
                <text x={267 + i * 83} y="171" textAnchor="middle" className={styles.timerDigit}>{n}</text>
                {i < 2 && <path d={`M${305 + i * 83} 155l6 5-6 5`} fill="none" stroke="#879a6d" strokeWidth="2" />}
            </g>)}
            <text x="350" y="212" textAnchor="middle" className={styles.drawingSmall}>{t("guide.exampleDuration")}</text>
            <rect x="256" y="238" width="188" height="56" rx="28" fill="#a73c34" />
            <circle cx="290" cy="266" r="9" fill="#fff1dc" />
            <text x="366" y="276" textAnchor="middle" className={styles.drawingButton}>{t("guide.recordButton")}</text>
        </>}
        {step === "finish" && <>
            <ellipse cx="155" cy="252" rx="101" ry="18" fill="#cbd4ad" />
            <path d="M58 139Q155 104 252 139L235 228Q155 273 75 228Z" fill="#b9854c" stroke="#805938" strokeWidth="4" />
            <ellipse cx="155" cy="139" rx="97" ry="34" fill="#65472f" stroke="#deb47a" strokeWidth="4" />
            {Array.from({ length: 12 }, (_, i) => <Shell key={i} x={100 + (i % 4) * 35} y={128 + Math.floor(i / 4) * 13} scale={1.45} />)}
            <g transform="translate(293 78) rotate(5 75 95)">
                <rect width="158" height="202" rx="18" fill="#fffcf0" stroke="#cdb88d" strokeWidth="2" />
                {[51, 102, 153].map(y => <g key={y}><Check x={34} y={y} /><path d={`M62 ${y}H130`} stroke="#a9bc99" strokeWidth="6" strokeLinecap="round" /></g>)}
            </g>
            <path d="M255 32l13 26 29 4-21 20 5 29-26-14-26 14 5-29-21-20 29-4Z" fill="#f5cd66" stroke="#ba8840" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="248" cy="73" r="2.5" fill="#73532c" /><circle cx="263" cy="73" r="2.5" fill="#73532c" />
            <path d="M249 82q6 6 12 0" fill="none" stroke="#73532c" strokeWidth="2" strokeLinecap="round" />
        </>}
    </svg>;
}
