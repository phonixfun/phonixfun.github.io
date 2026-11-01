import { proxy, useSnapshot } from "valtio";
import { Theme } from "./Theme";

export type Scenes = "MainMenu" | "ChooseTheme" | "Registration" | "SavedSessions" | "Game" | "Review" | "Tutorial" | "Credits";
/** Navigation only. Match data, audio and presentation handles have separate owners. */
export const state = proxy<{ theme: Theme | null; scene: Scenes; sessionId: string | null }>({ theme: null, scene: "MainMenu", sessionId: null });
export const useStore = () => useSnapshot(state);
