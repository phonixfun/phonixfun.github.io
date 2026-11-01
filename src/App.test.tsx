/** @jest-environment jsdom */
/* eslint-disable testing-library/no-unnecessary-act -- ReactDOM tests require act. */
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Simulate } from "react-dom/test-utils";
import { afterEach, expect, it, jest } from "@jest/globals";
import App from "./App";
const mockNavigation = { scene: "Game" };
jest.mock("./utils/useStore", () => ({ useStore: () => mockNavigation }));

Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { value: true, configurable: true });
let mockMounted = false;
const mockReset = jest.fn(() => { expect(mockMounted).toBe(false); });
jest.mock("./session/client", () => ({ useSession: () => ({ session: { id: "test-session", board: { phase: { kind: "select" } } } }), controller: { pause: () => undefined } }));
jest.mock("./recording/client", () => ({ recorder: { interrupt: () => undefined }, useRecorder: () => ({ phase: "idle" }) }));
jest.mock("./components/UI", () => { const { useGraphics } = require("./contexts/GraphicsContext"); return { UI: function MockUI() { const { ready } = useGraphics(); return <button id="select-pit" disabled={!ready}>Select pit</button>; } }; });
jest.mock("./components/Game", () => { const { useEffect } = require("react"); return {
    resetGraphicsErrors: () => mockReset(),
    Game: function MockGame({ onReady, onError }: { onReady: () => void; onError: () => void }) {
        useEffect(() => { mockMounted = true; return () => { mockMounted = false; }; }, []);
        return <div id="graphics"><button id="loaded" onClick={onReady}>Loaded</button><button id="failed" onClick={onError}>Fail</button></div>;
    },
}; });
afterEach(() => { mockNavigation.scene = "MainMenu"; jest.clearAllMocks(); });
it("gates input until graphics commit, unmounts graphics for review, and retries only after releasing consumers", async () => {
    const host = document.createElement("div"), root = createRoot(host);
    const disabled = () => host.querySelector<HTMLButtonElement>("#select-pit")!.disabled;
    mockNavigation.scene = "Game";
    await act(async () => { root.render(<App />); });
    expect(disabled()).toBe(true);
    await act(async () => { Simulate.click(host.querySelector("#loaded")!); }); expect(disabled()).toBe(false);
    await act(async () => { mockNavigation.scene = "Review"; root.render(<App />); }); expect(host.querySelector("#graphics")).toBeNull();
    await act(async () => { mockNavigation.scene = "Game"; root.render(<App />); }); expect(disabled()).toBe(true);
    await act(async () => { Simulate.click(host.querySelector("#failed")!); }); expect(disabled()).toBe(true); expect(mockMounted).toBe(false);
    const retry = [...host.querySelectorAll("button")].find(button => button.textContent === "Coba muat grafis lagi")!;
    await act(async () => { Simulate.click(retry); }); expect(mockReset).toHaveBeenCalledTimes(1); expect(disabled()).toBe(true);
    await act(async () => { Simulate.click(host.querySelector("#loaded")!); }); expect(disabled()).toBe(false);
    await act(async () => { root.unmount(); });
});

