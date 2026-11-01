/** @jest-environment jsdom */
/* eslint-disable testing-library/no-unnecessary-act -- ReactDOM tests require act. */
import { act, useContext } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, jest } from "@jest/globals";
import { initialLanguage, isLangKey, LangContext, LangContextProvider } from "./LangContext";
import { getLanguage, languages, LangKey, selectLanguage } from "../data/lang";
import { createTranslator, formatDateTime, MessageKey, messages, text } from "../data/messages";
Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { value: true, configurable: true });
afterEach(() => { jest.restoreAllMocks(); localStorage.clear(); window.history.replaceState({}, "", "/"); });
it("rejects inherited or corrupted language keys and respects a valid URL override", () => {
    expect(isLangKey("toString")).toBe(false); expect(isLangKey("__proto__")).toBe(false);
    localStorage.setItem("lang", "broken"); expect(initialLanguage()).toBe("id");
    window.history.replaceState({}, "", "/?lang=id"); expect(initialLanguage()).toBe("id");
});
it("renders translated children and document metadata when preference storage throws", async () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(() => selectLanguage("id")).not.toThrow();
    const host = document.createElement("div"), root = createRoot(host);
    function Child() { const { t } = useContext(LangContext); return <p>{t("recording.playerLabel", { playerName: "<Dewi>" })}</p>; }
    await act(async () => { root.render(<LangContextProvider><Child /></LangContextProvider>); });
    expect(host.textContent).toBe("Rekaman <Dewi>"); expect(host.querySelector("dewi")).toBeNull(); expect(document.documentElement.lang).toBe("id");
    await act(async () => { root.unmount(); });
});

it("shares locale changes across React, service messages, date formatting, and saved preferences", async () => {
    // A test-only locale demonstrates switching without shipping unrequested translations.
    const key = "test" as LangKey;
    Object.defineProperty(languages, key, { configurable: true, value: { key, name: "Test", shortName: "TEST", locale: "en-GB" } });
    Object.defineProperty(messages, key, { configurable: true, value: { ...messages.id, "recording.playerLabel": "Voice for {playerName}" } });
    const host = document.createElement("div"), root = createRoot(host);
    const date = "2026-11-01T12:00:00Z";
    function Child() {
        const { t, dateTime } = useContext(LangContext);
        return <><p>{t("recording.playerLabel", { playerName: "Dewi" })}</p><time>{dateTime(date)}</time></>;
    }
    try {
        await act(async () => { root.render(<LangContextProvider><Child /></LangContextProvider>); });
        await act(async () => { selectLanguage(key); });
        expect(host.querySelector("p")!.textContent).toBe("Voice for Dewi");
        expect(text("recording.playerLabel", { playerName: "Dewi" })).toBe("Voice for Dewi");
        expect(getLanguage()).toBe(key); expect(localStorage.getItem("lang")).toBe(key);
        expect(document.documentElement.lang).toBe(key);
        expect(host.querySelector("time")!.textContent).toBe(new Date(date).toLocaleString("en-GB"));
        expect(formatDateTime(date)).toBe(new Date(date).toLocaleString("en-GB"));
        await act(async () => { selectLanguage("id"); });
        expect(host.querySelector("p")!.textContent).toBe("Rekaman Dewi");
    } finally {
        await act(async () => { selectLanguage("id"); root.unmount(); });
        Reflect.deleteProperty(languages, key); Reflect.deleteProperty(messages, key);
    }
});

it("allows translators to reorder named values and change wording without changing lookup keys", () => {
    const original = messages.id["game.pitLabel"];
    try {
        messages.id["game.pitLabel"] = "{shells} shells in pit {pit}; again {pit}";
        expect(createTranslator("id")("game.pitLabel", { pit: 2, shells: 7 })).toBe("7 shells in pit 2; again 2");
        expect(createTranslator("unknown")("game.pitLabel", { pit: 3, shells: 9 })).toBe("9 shells in pit 3; again 3");
        expect(() => text("unknown.key" as MessageKey)).toThrow("Unknown translation key");
    } finally { messages.id["game.pitLabel"] = original; }
});
