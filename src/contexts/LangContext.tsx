import { PropsWithChildren, createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { LangKey, LangProps, Translation, languages, translations } from "@data/lang";
import { createTranslator } from "../data/messages";

export function isLangKey(value: string | null): value is LangKey {
    return value !== null && Object.prototype.hasOwnProperty.call(translations, value);
}
export function initialLanguage(): LangKey {
    const param = new URLSearchParams(window.location.search).get("lang");
    if (isLangKey(param)) return param;
    try { const saved = localStorage.getItem("lang"); if (isLangKey(saved)) return saved; } catch { /* Restricted storage must not prevent startup. */ }
    return "id";
}
export type LangState = { translation: Translation; selected: LangProps };
export type LangContextProps = { lang: LangState; select: (key: LangKey) => void; languages: typeof languages; t: ReturnType<typeof createTranslator> };
export const LangContext = createContext<LangContextProps>({
    lang: { translation: translations.id, selected: languages.id }, select: () => undefined, languages, t: createTranslator("id"),
});
export const useText = () => useContext(LangContext).t;
export function LangContextProvider({ children }: PropsWithChildren) {
    const [key, setKey] = useState<LangKey>(initialLanguage);
    const select = useCallback((next: LangKey) => { if (isLangKey(next)) setKey(next); }, []);
    useEffect(() => {
        document.documentElement.lang = key;
        try { localStorage.setItem("lang", key); } catch { /* Language remains usable without persistent preferences. */ }
    }, [key]);
    const value = useMemo(() => ({ lang: { translation: translations[key], selected: languages[key] }, select, languages, t: createTranslator(key) }), [key, select]);
    return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}
