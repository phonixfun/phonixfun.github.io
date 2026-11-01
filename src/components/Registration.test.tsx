/** @jest-environment jsdom */
/* eslint-disable testing-library/no-unnecessary-act -- These tests use ReactDOM directly, which requires act. */
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { Simulate } from "react-dom/test-utils";
import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
import { Registration } from "./Registration";
import { createSession, SessionBundle } from "../session/model";
import * as vocabulary from "../session/vocabulary";
import { repository, StorageError } from "../storage/repository";

jest.mock("@utils/Config", () => ({ assetPath: (path: string) => path }));
Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", { value: true, configurable: true });

const catalog = () => vocabulary.parseVocabulary({ schemaVersion: 1, version: "test", themes: Object.fromEntries(vocabulary.THEME_IDS.map(id => [id, [{ id: `word-${id}`, text: `Word ${id}`, durationSeconds: 3 }]])) });
const student = { name: "Déwi", schoolName: "Sekolah Uji", gradeLevel: "4A" };
let host: HTMLDivElement;
let root: Root;
let completed: ReturnType<typeof jest.fn>;
function button() { return host.querySelector<HTMLButtonElement>('button[type="submit"]')!; }
async function render(theme: vocabulary.ThemeId = "1") { await act(async () => { root.render(<Registration theme={theme} onBack={() => undefined} onComplete={completed} />); }); }
async function fillPlayers() {
    await act(async () => {
        for (const seat of [0, 1]) for (const [key, value] of Object.entries(student)) {
            const input = host.querySelector<HTMLInputElement>(`#player-${seat}-${key}`)!;
            input.value = value; Simulate.change(input);
        }
    });
}
async function submit() { await act(async () => { Simulate.submit(host.querySelector("form")!); }); }

beforeEach(() => {
    host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
    completed = jest.fn();
    jest.spyOn(vocabulary, "loadVocabulary").mockResolvedValue(catalog());
    jest.spyOn(repository, "initialize").mockResolvedValue(undefined);
    jest.spyOn(repository, "createSession").mockResolvedValue(undefined);
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); jest.restoreAllMocks(); });

it("requires both complete rosters and waits for the session transaction before starting", async () => {
    let commit!: () => void;
    jest.spyOn(repository, "createSession").mockReturnValue(new Promise<void>(resolve => { commit = resolve; }));
    await render(); expect(button().disabled).toBe(true);
    await fillPlayers(); expect(button().disabled).toBe(false);
    await submit(); await submit();
    expect(repository.createSession).toHaveBeenCalledTimes(1);
    expect(completed).not.toHaveBeenCalled(); expect(button().disabled).toBe(true);
    await act(async () => { commit(); });
    const saved = completed.mock.calls[0][0] as SessionBundle;
    expect(saved.participants.map(p => p.name)).toEqual(["Déwi", "Déwi"]);
    expect(saved.participants[0].id).not.toBe(saved.participants[1].id);
    expect(saved.session.vocabulary[0].id).toBe("word-1");
});

it("keeps input and remains retryable after a failed local save", async () => {
    jest.spyOn(repository, "createSession").mockRejectedValueOnce(new StorageError("quota", "Full"));
    await render(); await fillPlayers(); await submit();
    expect(completed).not.toHaveBeenCalled(); expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(host.querySelector<HTMLInputElement>("#player-1-name")!.value).toBe("Déwi");
    expect(button().disabled).toBe(false);
    await submit(); expect(completed).toHaveBeenCalledTimes(1);
});

it("shows retry on vocabulary failure and ignores an obsolete theme response", async () => {
    jest.spyOn(vocabulary, "loadVocabulary").mockRejectedValueOnce(new Error("Offline"));
    await render(); expect(host.querySelector('[role="alert"]')).not.toBeNull(); expect(button().disabled).toBe(true);
    await act(async () => { Simulate.click(host.querySelector<HTMLButtonElement>('[role="alert"] button')!); });
    expect(host.querySelector('[role="alert"]')).toBeNull();
    let stale!: (value: vocabulary.VocabularyCatalog) => void;
    jest.spyOn(vocabulary, "loadVocabulary").mockImplementationOnce(() => new Promise(resolve => { stale = resolve; }));
    await render("2"); expect(host.querySelector("fieldset")!.disabled).toBe(true);
    await render("3");
    const staleCatalog = catalog(); staleCatalog.version = "obsolete";
    await act(async () => { stale(staleCatalog); });
    await fillPlayers(); await submit();
    const saved = completed.mock.calls[0][0] as SessionBundle;
    expect(saved.session.themeId).toBe("3"); expect(saved.session.vocabularyVersion).toBe("test");
});

it("starts empty despite a saved roster and requires input instead of placeholder examples", async () => {
    let id = 0;
    const old = createSession(catalog(), "1", [student, student], { id: () => `old-${++id}` });
    jest.spyOn(repository, "getLastRegistration").mockResolvedValue(old);
    await render();
    expect(repository.getLastRegistration).not.toHaveBeenCalled();
    for (const input of Array.from(host.querySelectorAll("input"))) {
        expect(input.value).toBe("");
        expect(input.placeholder).toMatch(/^Contoh: /);
    }
    expect(button().disabled).toBe(true);
    await fillPlayers();
    await submit();
    const saved = completed.mock.calls[0][0] as SessionBundle;
    expect(saved.session.id).not.toBe(old.session.id);
    expect(saved.participants[0].id).not.toBe(old.participants[0].id);
});

it("does not start a game after registration has unmounted during a save", async () => {
    let commit!: () => void;
    jest.spyOn(repository, "createSession").mockReturnValue(new Promise<void>(resolve => { commit = resolve; }));
    await render(); await fillPlayers(); await submit();
    await act(async () => { root.render(<div>Menu</div>); });
    await act(async () => { commit(); });
    expect(completed).not.toHaveBeenCalled();
});

it("keeps database readiness separate from vocabulary readiness", async () => {
    let ready!: () => void;
    jest.spyOn(repository, "initialize").mockReturnValue(new Promise<void>(resolve => { ready = resolve; }));
    await render();
    expect(host.textContent).toContain("Menyiapkan penyimpanan lokal");
    expect(host.textContent).not.toContain("Memuat kosakata");
    expect(host.querySelector("fieldset")!.disabled).toBe(true);
    await act(async () => { ready(); });
    expect(host.querySelector("fieldset")!.disabled).toBe(false);
});
