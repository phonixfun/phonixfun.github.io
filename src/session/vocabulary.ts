export const THEME_IDS = ["1", "2", "3", "4", "5"] as const;
export type ThemeId = typeof THEME_IDS[number];
export const MIN_RECORDING_SECONDS = 1;
export const MAX_RECORDING_SECONDS = 30;

export interface VocabularyItem {
    readonly id: string;
    readonly text: string;
    readonly durationSeconds: number;
}

export interface VocabularyCatalog {
    schemaVersion: 1;
    version: string;
    themes: Record<ThemeId, VocabularyItem[]>;
}

export class ValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ValidationError";
    }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateItems(value: unknown): VocabularyItem[] {
    if (!Array.isArray(value) || value.length === 0) throw new ValidationError("Vocabulary must contain at least one item.");
    const ids = new Set<string>();
    return value.map((item: unknown) => {
        if (!isRecord(item) || typeof item.id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(item.id)) {
            throw new ValidationError("Each vocabulary item needs a stable ID.");
        }
        if (ids.has(item.id)) throw new ValidationError(`Duplicate vocabulary ID: ${item.id}`);
        ids.add(item.id);
        if (typeof item.text !== "string" || !item.text.trim() || item.text.length > 500) {
            throw new ValidationError(`Invalid vocabulary text: ${item.id}`);
        }
        if (typeof item.durationSeconds !== "number" || !Number.isFinite(item.durationSeconds) ||
            item.durationSeconds < MIN_RECORDING_SECONDS || item.durationSeconds > MAX_RECORDING_SECONDS) {
            throw new ValidationError(`Recording duration must be ${MIN_RECORDING_SECONDS}–${MAX_RECORDING_SECONDS} seconds: ${item.id}`);
        }
        return { id: item.id, text: item.text.trim(), durationSeconds: item.durationSeconds };
    });
}

export function parseVocabulary(value: unknown): VocabularyCatalog {
    if (!isRecord(value) || value.schemaVersion !== 1 || typeof value.version !== "string" || !value.version.trim() || !isRecord(value.themes)) {
        throw new ValidationError("Unsupported or incomplete vocabulary catalog.");
    }
    const themes = {} as VocabularyCatalog["themes"];
    for (const id of THEME_IDS) themes[id] = validateItems(value.themes[id]);
    return { schemaVersion: 1, version: value.version, themes };
}

export async function loadVocabulary(url: string, signal: AbortSignal): Promise<VocabularyCatalog> {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error("Vocabulary could not be loaded.");
    return parseVocabulary(await response.json());
}
