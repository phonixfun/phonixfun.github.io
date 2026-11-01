/** Locale metadata and shared selection. Human-authored messages live in locales/*.json. */
export const languages = {
    id: { key: "id", name: "Bahasa Indonesia", shortName: "ID", locale: "id-ID" },
} as const;
export type LangKey = keyof typeof languages;
export const DEFAULT_LANGUAGE: LangKey = "id";
export function isLangKey(value: unknown): value is LangKey {
    return typeof value === "string" && Object.prototype.hasOwnProperty.call(languages, value);
}
export function initialLanguage(): LangKey {
    if (typeof window === "undefined") return DEFAULT_LANGUAGE;
    const param = new URLSearchParams(window.location.search).get("lang");
    if (isLangKey(param)) return param;
    try { const saved = localStorage.getItem("lang"); if (isLangKey(saved)) return saved; } catch { /* Storage may be restricted. */ }
    return DEFAULT_LANGUAGE;
}
let selected = initialLanguage();
const listeners = new Set<() => void>();
export const getLanguage = () => selected;
export function selectLanguage(key: LangKey) {
    if (!isLangKey(key)) return;
    try { localStorage.setItem("lang", key); } catch { /* Selection still works without persistence. */ }
    if (selected === key) return;
    selected = key;
    listeners.forEach(listener => listener());
}
export function subscribeLanguage(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
