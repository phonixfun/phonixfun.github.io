# Congklak rules and regression scenarios

Recorded 2026-11-01 for implementation-plan T01. These are the behavior contract implemented by the Phase 2 pure transitions and tested in `src/game/rules.test.ts`.

## Sources and variant decisions

Reviewed the supplied [Indonesian play instructions](../../Langkah%20bermain%20phonnix%20fun%20congklak.docx), [English play instructions](../../%5BENG%5D%20Langkah%20bermain%20phonnix%20fun%20congklak.docx), and [response to revisions](../../Balasan%20Perbaikan.docx), together with `src/components/Game.tsx`. The latest requested recording and 0–2 teacher-assessment workflow supersedes the documents' speech-recognition and older grading details.

1. Two players each own seven small pits and one store. Start with seven shells per pit, empty stores, and **98 shells total**. Choose the starting seat once when creating a session and retain it in its checkpoint.
2. Select a nonempty pit on the current player's side. Pick up all its shells and sow one at a time clockwise, including that player's store and skipping the opponent's store. In the existing renderer's numbering the path is own pits 0–6 → own store → opponent pits 0–6 → own pits 0–6. Physically opposite pits use the other seat and index `6 - pit`.
3. Landing in the current player's store grants another selection if the board has not ended.
4. Landing in a small pit that already contained shells triggers relay sowing: pick up that pit's entire contents, including the landing shell, and continue. This applies on either side.
5. Landing in an empty pit on the current player's side captures the shells in the opposite pit into the current player's store. **The landing shell stays in its own pit.** The supplied instructions describe taking the opposite pit's contents, and the current implementation does this; do not silently switch to a variant that also takes the landing shell.
6. If that opposite pit is empty, capture nothing and pass the turn. This edge case is not separately spelled out in the documents; it is the selected interpretation consistent with the existing engine. Landing in an empty opponent pit also passes the turn without capture.
7. At a completed move/capture boundary, if either side's small pits are empty, sweep every remaining small-pit shell into its owner's store and finish. Do not test for endgame halfway through picking up or distributing shells. Endgame takes precedence over granting an extra turn. If both sides are empty, finish immediately without a collection animation.
8. More shells in a store wins; equal scores are a draw. A finished board has no carried shells, no shells in small pits, and store totals summing to 98. Freeze this result; subsequent recording coverage and teacher grades cannot change it.

## Board regression fixtures

Each local landing fixture describes the affected pits; retain the other shells in unaffected locations so the total remains 98. Keep another nonempty pit on each side unless the scenario explicitly tests endgame. Test logical outcomes independently from the animation queue.

| Fixture | Given / action | Expected outcome |
| --- | --- | --- |
| Initial state | Start with seat 1 | Fourteen pits of seven; stores and hand empty; seat 1 selects; 98 distinct shell IDs |
| Ordinary sow / extra turn | From the initial board, seat 0 picks pit 0 with seven shells | Own pits 1–6 each become eight; own pit 0 becomes empty; own store becomes one; opponent pits unchanged; seat 0 selects again |
| Skip opponent store | Seat 0 is sowing with two shells after opponent pit 6 | Next destinations are own pits 0 and 1; opponent store unchanged |
| Relay | Last shell lands in a small pit containing three shells | Pit briefly holds four; pick up all four for the same player's next sowing segment; no turn change |
| Own empty / occupied opposite | Last shell lands in own empty pit; opposite holds four | Own landing pit holds one; opposite becomes empty; own store increases by four; pass turn unless endgame applies |
| Own empty / empty opposite | Last shell lands in own empty pit; opposite is empty | Own pit holds one; stores unchanged; pass turn |
| Opponent empty | Last shell lands in opponent empty pit | Opponent pit holds one; no capture; pass turn |
| Empty side | Own side empty, opponent side has 18 shells, stores are 40 and 40 | Sweep 18 to opponent store; result 40–58; opponent wins |
| Sparse sweep | Remaining pit groups are A, empty, B, empty, C | Animate A, B, C once each; no replay of A or fabricated empty movement |
| Both empty / draw | Both sides empty, hand empty, stores 49 and 49 | Immediate draw; no zero-length path lookup or collection loop |
| Both empty / win | Both sides empty, hand empty, stores 52 and 46 | Seat 0 wins, emitted once |
| Temporary empty side | A pickup temporarily empties a player's side but shells remain in hand | Continue sowing; do not sweep or finish yet |
| Duplicate notification | Receive the same saved-recording completion twice | Advance its associated operation at most once |
| New match | Register a new game after a prior session | Fresh 98-shell board and new session/participant IDs; preserve previous rosters, attempts, and grades |

Touch selection without hover, picking an empty/opponent pit, cancellation during animation, and stale events from a previous session are additional transition/controller regressions for T02/T06/T09.

## Session and assessment invariants

- Exactly two participants, seats 0 and 1. Both provide trimmed nonempty name, school, and grade/class. Same names are allowed; session and participant IDs determine ownership.
- Session vocabulary is a copy of the selected theme, including stable item IDs, instructed text, and configured durations. Historical records do not follow later edits to the JSON.
- A prompt freezes session/player/item/operation identity before capture begins. A turn change must never reassign its recording.
- Every shell belongs to exactly one pit, store, or hand. Positions in the physics scene are presentation data, not the future rules engine's authority.
- A complete recording's blob, metadata, prompt status, per-player coverage, and pending completion event commit together. Failed/interrupted attempts and failed writes cannot satisfy coverage. Replaying the saved event cannot repeat a move.
- Both players need a complete saved attempt for every item in the selected theme. After board completion, T27 supplies remaining prompts. Silence can still be a complete attempt; only a teacher judges pronunciation.
- One score per session/player/item: `null` = unscored, `0` = incorrect/no response, `1` = partially correct, `2` = correct. Repeated attempts do not increase the maximum score.
- Per-player assessment completion requires all assigned scores and actual saved audio evidence. Whole-session completion requires the board result and both completed assessments. Editing a grade returns that player's assessment to draft.
- Starting another game never deletes evidence. Browser data removal/eviction can remove local records; later export tasks provide independent copies.

Phase 2 tests execute the landing/sowing/endgame fixtures, shell-conservation checks over complete games, and recording/controller/repository recovery. Physical-device validation is tracked separately in the Phase 2 notes.
