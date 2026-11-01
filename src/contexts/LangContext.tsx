import { PropsWithChildren, createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { getLanguage, LangKey, languages, selectLanguage, subscribeLanguage } from "@data/lang";
import { createTranslator, formatDateTime } from "../data/messages";

export { initialLanguage, isLangKey } from "@data/lang";
export type LangContextProps = {
    language: LangKey;
    select: typeof selectLanguage;
    languages: typeof languages;
    t: ReturnType<typeof createTranslator>;
    dateTime: (value: string) => string;
};
export const LangContext = createContext<LangContextProps>({
    language: getLanguage(), select: selectLanguage, languages,
    t: createTranslator(getLanguage()), dateTime: formatDateTime,
});
export const useText = () => useContext(LangContext).t;
export const useDateTime = () => useContext(LangContext).dateTime;
export function LangContextProvider({ children }: PropsWithChildren) {
    const language = useSyncExternalStore(subscribeLanguage, getLanguage);
    useEffect(() => { document.documentElement.lang = language; }, [language]);
    const value = useMemo(() => ({ language, select: selectLanguage, languages,
        t: createTranslator(language), dateTime: (date: string) => formatDateTime(date, language),
    }), [language]);
    return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}
