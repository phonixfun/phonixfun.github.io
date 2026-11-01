import indonesian from "./locales/id.json";
import { DEFAULT_LANGUAGE, getLanguage, isLangKey, languages, LangKey } from "./lang";

export type MessageKey = keyof typeof indonesian;
export type MessageCatalog = Record<MessageKey, string>;
export type MessageValues = Readonly<Record<string, string | number>>;
export const messages: Record<LangKey, MessageCatalog> = { id: indonesian };

/** Values are plain text, never HTML. Keys and named placeholders stay stable across locales. */
export function createTranslator(language: string) {
    const catalog = messages[isLangKey(language) ? language : DEFAULT_LANGUAGE];
    return (key: MessageKey, values: MessageValues = {}): string => {
        const message = Object.prototype.hasOwnProperty.call(catalog, key) ? catalog[key] : indonesian[key];
        if (typeof message !== "string") throw new Error(`Unknown translation key: ${key}`);
        return message.replace(/\{(\w+)\}/g, (match, name) => Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match);
    };
}
/** Service messages use the same selected language as React, including QR-only pages. */
export const text = (key: MessageKey, values?: MessageValues) => createTranslator(getLanguage())(key, values);
export const formatDateTime = (value: string, language = getLanguage()) => new Date(value).toLocaleString(languages[language].locale);
