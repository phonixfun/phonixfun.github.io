import { useSyncExternalStore } from "react";
import { controller } from "../session/client";
import { repository } from "../storage/repository";
import { RecordingService } from "./service";

export const recorder = new RecordingService(repository, id => controller.recordingSaved(id));
export const useRecorder = () => useSyncExternalStore(recorder.subscribe, recorder.getSnapshot);
