/** @jest-environment jsdom */
/* eslint-disable testing-library/no-unnecessary-act -- ReactDOM tests require act. */
import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, jest } from "@jest/globals";
import { Dialog } from "./Dialog";
Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { value: true, configurable: true });
afterEach(() => { jest.restoreAllMocks(); });
it("handles Escape and native close, ignores StrictMode's stale close, and restores focus", async () => {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function(this: HTMLDialogElement) { this.open = true; } });
    Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: function(this: HTMLDialogElement) { this.open = false; queueMicrotask(() => this.dispatchEvent(new Event("close"))); } });
    const opener = document.createElement("button"), host = document.createElement("div");
    document.body.append(opener, host); opener.focus(); const root = createRoot(host), dismiss = jest.fn();
    await act(async () => { root.render(<StrictMode><Dialog onDismiss={dismiss}><button>Continue</button></Dialog></StrictMode>); });
    expect(dismiss).not.toHaveBeenCalled();
    const dialog = host.querySelector("dialog")!;
    await act(async () => { dialog.dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(dismiss).toHaveBeenCalledTimes(1);
    await act(async () => { dialog.close(); }); expect(dismiss).toHaveBeenCalledTimes(2);
    await act(async () => { root.unmount(); }); expect(document.activeElement).toBe(opener);
    host.remove(); opener.remove();
});
