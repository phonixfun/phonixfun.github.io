import { repository } from "../../src/storage/repository";
import { newId } from "../../src/session/model";
import { parseVocabulary } from "../../src/session/vocabulary";
import { assessmentFixture } from "../fixtures/assessment";

const button = document.querySelector<HTMLButtonElement>("#create")!, status = document.querySelector<HTMLElement>("#status")!;
button.onclick = async () => {
    button.disabled = true; status.textContent = "Creating isolated synthetic assessment…";
    try {
        const catalog = parseVocabulary(await (await fetch("/data/words.json")).json());
        const snapshot = await assessmentFixture(repository, catalog.themes["1"], newId);
        // One player starts with 14 graded rows, making the final pending/zero/finish path easy to inspect.
        for (const [index, item] of snapshot.session.vocabulary.slice(0, -1).entries()) await repository.saveScore(snapshot.session.id, snapshot.participants[0].id, item.id, index % 3 as 0 | 1 | 2);
        status.textContent = `Ready: ${snapshot.session.id}. Both players have all 15 silent WAV recordings. Player one has 14 grades; player two is ungraded.`;
    } catch (error) { status.textContent = error instanceof Error ? error.message : "Fixture failed"; }
    finally { button.disabled = false; }
};
