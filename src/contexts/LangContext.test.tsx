/** @jest-environment jsdom */
/* eslint-disable testing-library/no-unnecessary-act -- ReactDOM tests require act. */
import { act, useContext } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, jest } from "@jest/globals";
import { initialLanguage, isLangKey, LangContext, LangContextProvider } from "./LangContext";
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
    const host = document.createElement("div"), root = createRoot(host);
    function Child() { const { t } = useContext(LangContext); return <p>{t("Rekaman {name}", { name: "<Dewi>" })}</p>; }
    await act(async () => { root.render(<LangContextProvider><Child /></LangContextProvider>); });
    expect(host.textContent).toBe("Rekaman <Dewi>"); expect(host.querySelector("dewi")).toBeNull(); expect(document.documentElement.lang).toBe("id");
    await act(async () => { root.unmount(); });
});
