/** Indonesian source messages are translation keys (gettext style).
 * Add another locale here and in lang.tsx together. Interpolation never renders HTML. */
import indonesian from "./messages.id.json";
export const messages: Record<string, Record<string, string>> = { id: indonesian };
export function createTranslator(language: string) {
    return (message: string, values: Record<string, string | number> = {}) =>
        (messages[language]?.[message] ?? message).replace(/\{(\w+)\}/g, (match, name) => Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match);
}
export const text = createTranslator("id");
