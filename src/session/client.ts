import { useSyncExternalStore } from "react";
import { repository } from "../storage/repository";
import { SessionController } from "./controller";

/** UI metadata only. Audio, streams and physics objects belong to their own services. */
export const controller = new SessionController(repository);
export const useSession = () => useSyncExternalStore(controller.subscribe, controller.getSnapshot);
