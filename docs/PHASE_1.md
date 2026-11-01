# Phase 1 implementation notes

This is the historical Phase 1 snapshot. [Phase 2 notes](PHASE_2.md) supersede its legacy-engine bridge, database version, acknowledgement API and deferred recording/coverage descriptions.

Implemented 2026-11-01: contracts, local data, registration, and credits from T01/T03/T08/T26/T25/T29. See the [implementation plan](../IMPLEMENTATION_PLAN.md) and [rule fixtures](GAME_RULES.md).

## Available in the application

Main menu → theme → two-player registration → board. Both players supply their name, school, and grade/class. Fields allow Unicode names; trimmed limits are 100/160/30 characters respectively. Player two can copy player one's school/class and edit either field. The game starts only after validated vocabulary and the roster/session transaction are saved. Names and seat numbers appear on the corresponding board sides and the active pronunciation prompt.

New registrations now start empty, with example placeholders for name, school, and class. A follow-up correction removed automatic reuse of the last saved roster; saved sessions still retain their registered participants. Each new game creates new identities, even when both names match. The **Sesi tersimpan** menu lists saved rosters after reload without requiring registration. At this phase it is a roster/history view, not a resume-game or teacher-playback interface.

Credits remain accessible from the main menu and show Founder **Depi Prihamdani**, Developer **Kronoxis**, and Translator **Acesteels**.

## Modules and ownership

| Module | Responsibility |
| --- | --- |
| `src/game/model.ts` | Serializable board, discriminated phases/result, deterministic initial shell IDs, 98-shell invariant |
| `src/session/vocabulary.ts` | Catalog parsing, duration/text/ID validation, abortable loading |
| `src/session/model.ts` | Roster, session, prompt, recording, assessment and event contracts; identity/association checks |
| `src/session/client.ts` | Valtio UI-visible session/participant metadata, without audio blobs or media objects |
| `src/storage/repository.ts` | IndexedDB migrations, transactions, snapshots, attempts, audio, grade revisions and pending completion events |
| `src/components/Registration.tsx` | Registration/loading/retry flow and saved-roster list |

The legacy mixed game store remains for the existing renderer. Registration passes a text-only vocabulary adapter and the persisted first seat into that engine. The new model uses explicit phases and seat 0/1; removal of the old `player = -1`, suffix-based actions, physics ownership, and effect-driven transitions belongs to T09–T11. Avoid extending the legacy store with recorder objects or blobs.

## Vocabulary format

`public/data/words.json` now has `schemaVersion: 1`, `version: "2026-11-01"`, and five named themes containing `{ id, text, durationSeconds }` objects. All 75 existing words are preserved with 3-second durations. The version identifies the catalog content; increment it when publishing changed content. Preserve an item's ID when editing it and assign a new ID for a distinct item.

Supported duration range is **1–30 seconds**, finite numbers, allowing fractional durations. Text must be nonblank and at most 500 characters; IDs use letters, digits, underscores, or hyphens, at most 100 characters, and are unique within a theme. All five theme lists must be nonempty; singleton lists are supported. Bad data produces a retryable registration error and blocks starting. Obsolete requests are aborted/ignored.

The data migration is atomic: raw string arrays are rejected rather than silently defaulted. The only compatibility layer is the bounded sequential word selector for the old game. T27 will replace it with per-player coverage scheduling. A six-second sentence can already be represented and snapshotted, but timed capture requires T05.

## Local database and save contract

Database: `phonix-fun`, IndexedDB version **2**. Session record schema version **1** is separate from database version and catalog version.

| Store | Key / index | Data |
| --- | --- | --- |
| `sessions` | ID; `updatedAt` index | Immutable roster/item associations, board checkpoint, lifecycle, coverage, assessment states, pending completion events |
| `participants` | ID; `sessionId` index | Name, school, class, seat and owning session |
| `settings` | Key | Pointer to last registration |
| `prompts` | ID; `sessionId` index | Frozen instructed item/player/operation and pending/recorded/applied status |
| `recordings` | ID; session, prompt, compound session/player/item indexes | Attempt timestamps, durations, MIME type, status and blob reference |
| `blobs` | ID | Binary audio blob, loaded separately from metadata |
| `assessments` | Compound session/player/item key; session index | Nullable 0–2 score, revision and update timestamp |

Migration 1 establishes roster/session/settings stores; migration 2 adds recording and grading stores. These are the initial app migrations, with a version-one fixture tested for future upgrade safety. Upgrades run inside IndexedDB's upgrade transaction; errors abort without deleting the database. A future database version is reported as incompatible rather than replaced. Existing connections close on `versionchange`; blocked upgrades report that other tabs should be closed before retrying.

`createSession` atomically adds the session, both participants, and last-registration pointer. `createPrompt` derives text/duration from that session's snapshot and rejects foreign participants/items. `saveRecording` derives ownership from the prompt, never a live turn variable, and commits the blob, attempt, coverage, prompt status, and pending event together. Successful promises resolve after transaction completion. A retry with the same attempt ID returns the existing attempt without adding duplicate evidence or events; conflicting metadata fails.

Only `complete` attempts with nonempty audio count toward coverage. Interrupted attempts may preserve partial evidence but do not advance. The upcoming recording service must classify deadline completion versus interruption; this repository does not infer spoken correctness or enforce capture timers from audio bytes.

Recovery protocol for T05/T06/T09:

1. Load the saved session and query `pendingCompletions(sessionId)`.
2. Reconcile each event's operation ID against the pure game transition; compute the next logical checkpoint without advancing the renderer first.
3. Call `applyRecordingCompletion(sessionId, attemptId, expectedRevision, board)`. It checks the session revision and atomically saves the board checkpoint, marks the prompt applied, and removes the event.
4. Publish the returned checkpoint to the presentation. A repeated attempt is a no-op; a revision conflict requires reloading/recomputing rather than overwriting newer state.

The repository provides the durable handoff and tests crash-between-commit-and-acknowledgment behavior. The current game does **not** yet consume these events or persist ongoing board moves. T09 must add the operation/cursor details its pure engine needs to resume pending moves, and T06 must wire recovery into scene startup.

Grade writes update both the row and session assessment revision in one transaction. `null` and `0` remain distinct. `finishAssessment` checks all assigned scores and real, nonempty saved blobs. Editing a completed score returns that player's assessment to draft. The assessment UI and export completion flow are Phase 3 work.

Data stays in the same browser profile and origin; nothing is uploaded by this repository. It is not an automatic Files-app folder. Storage availability is checked by opening the database; storage estimates/persistence inspection helpers are available, and registration requests persistent storage when supported. Denial of persistence does not invalidate an ordinary successful save. Quota/storage/upgrade errors are retryable and never report a false save. Later T32 will add named downloads and storage-management UI.

## Validation

From `phonix-fun`, using the installed dependencies:

```powershell
npm.cmd test -- --runInBand
npm.cmd run typecheck -- --incremental false
node node_modules/eslint/bin/eslint.js src --ext .ts,.tsx
$env:CI = 'true'
$env:GENERATE_SOURCEMAP = 'false'
npm.cmd run build:check
```

`build:check` uses CRA/CRACO's ignored `build/` output. It avoids the existing deployment script, which clears/copies into the nested `dist` worktree. This phase does not commit or publish deployment output.

- 31 automated tests: vocabulary/board/session validation; Unicode and duplicate names; immutable snapshots; loading/retry/stale-response handling; save-before-start; double-submit/unmount protection; migrations, blocked/newer/unavailable databases; audio and grade rollback; reopen recovery; ownership isolation; idempotency; missing audio; unset/zero grades.
- TypeScript and ESLint checks; optimized production build.
- Local browser checks: desktop and 390-pixel-wide registration, required fields, school/class copy, saved roster after reload, prefilled repeat registration, correct names/seat labels, portrait-to-landscape scene transition, and credits on desktop/narrow screens. The board and both labels were also visually verified at the default viewport. These are viewport checks, not physical-device microphone/fullscreen or performance certification. The embedded browser's phone-sized fullscreen screenshots were scaled incorrectly; that scene transition was verified through its accessibility tree.
- Production build reports the existing large bundle (about 1.14 MB gzip) and old Browserslist dataset. The development compiler also reports a missing third-party MediaPipe source map. Bundle/dependency cleanup remains T23; neither broad dependency upgrades nor deployment were performed.

## Next integration points

Phase 2 must replace speech recognition with actual timed capture and connect the pure game transitions, recording handoff, reset, and recovery. Phase 3 adds per-player remaining-word coverage, teacher scoring, playback, CSV/QR, and named audio export. Tutorial and broader mobile accessibility/performance work remain in their planned phases. Phase 1's storage APIs are tested with audio blobs; the live application still uses the legacy speech-recognition gameplay and does not yet capture recordings or expose teacher grading.
