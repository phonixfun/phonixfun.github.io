# Phase 2 — Recorded gameplay

Historical Phase 2 delivery record. [Phase 3](PHASE_3.md) now supplies the teacher grading, history and export workflows described below as following work.

Implemented 2026-11-01. The Phase 2 code is in place; physical Android/iOS microphone, interruption, and codec checks remain release-validation work. Teacher score entry and exports remain Phase 3.

## Delivered flow

Register two players → select a nonempty pit on the active player's side → tap it again or press Confirm → activate the microphone once → press Record for the displayed item → wait for finalization and a successful local save → animate the corresponding move. Example pronunciation is optional, stops before recording, and never creates a student attempt. Microphone permission time is outside the recording countdown.

Each participant gets their own missing items first, in the frozen catalog order. Repeats become available only after that participant's list is covered. The board result is frozen before collecting any remaining items, alternating players when both still have missing items. Coverage counts completed attempts, including silence, and does not imply correct pronunciation.

After both players finish coverage, the game opens **Tinjau rekaman**, a read-only evidence-review route. It lists every assigned item, all attempts, status/duration, and lazily loaded playback. The same route is available for an incomplete session. Teacher score controls, completion/export actions, CSV, QR and audio downloads are still T28/T30–T32; recording completion does not mark an assessment graded.

The pause/quit dialog stops capture and example playback. Escape/cancel resumes the match; an interrupted recording must be repeated. Leaving a hidden page also pauses the game and stops tracks. A previously saved roster can be resumed from **Sesi tersimpan**, including a pending recording prompt. Quit/replay never deletes history. A failed audio save retains the captured blob in memory for **Coba simpan lagi**, using the same attempt ID. Leaving after the explicit quit warning discards unsaved bytes; the word stays pending.

## Architecture and state ownership

| Module | Owns |
| --- | --- |
| `src/game/model.ts`, `rules.ts` | Typed board, stable shells, legal selection, traversal, relay, capture, extra turns, sweep, result, continuations |
| `src/session/transitions.ts`, `coverage.ts` | Frozen prompt identity, per-player coverage/repeats, board-to-coverage-to-review routing |
| `src/session/controller.ts` | Serialized commands, pause state, stale-session guards, recovery and UI snapshots |
| `src/storage/repository.ts` | Atomic command/prompt commits, audio and grades, optimistic revisions, migrations and completion outbox |
| `src/recording/service.ts` | Single recorder/stream, monotonic countdown, codec negotiation, finalization, decode validation, failed-save retry |
| `src/components/board/` | Pit gestures and transfer presentation; all body references and animation cursors are private refs |
| `src/components/RecordingPanel.tsx`, `SessionReview.tsx` | Recording controls and draft playback; object URLs are revoked on unmount |
| `src/utils/useStore.ts` | Valtio navigation state only |

Immutable controller/recorder snapshots reach React through `useSyncExternalStore`. Countdown changes do not rebuild board paths or emit game events. Streams, blobs, bodies, timers and media objects never enter the navigation store or session snapshots.

The old 842-line physics/recognition effect chain was replaced with pure transitions and focused presentation modules. `SpeechRecognition`, fuzzy matching, transcript validation, automatic recognition starts, and the `?dev` recognition bypass are removed, along with the recognition package/type declarations in `package.json`.

### Logical moves and visual transfers

Every transfer commits logical ownership before presentation. Its checkpoint contains a unique sequence/operation ID, explicit source/destination and shell IDs, and a typed continuation. An animation completion acknowledges exactly that operation. Duplicate or old callbacks cannot repeat a transfer. Empty groups produce no animation; endgame sweeps consume one nonempty pit at a time, and both-empty boards finish immediately.

The existing board/shell assets and instancing remain. Shells now use guided kinematic transfers and deterministic resting positions instead of rope joints and collision-derived ownership. This deliberately changes the loose-bounce presentation to make movement repeatable. Rapier `useBeforePhysicsStep` drives `setNextKinematicTranslation`; movement cursors stay in refs. Initialization/checkpoint correction resets placement, rotations, velocities, forces and torques. This is an architectural change, not a measured mobile-performance claim; profiling remains Phase 5.

Stationary taps derive the selected pit from the receiving target. Hover is visual only. A drag beyond 8 pixels, pointer cancellation, leaving the target before release, opponent/empty pits, and input during movement cannot confirm a move. Selection stays highlighted and has a separate HTML confirmation button.

## Persistence and recovery

Database version **3** upgrades Phase 1 session schema **1 → 2** without replacing rosters, vocabulary, clips or grades. It adds the board sequence, current prompt ID, repeat cursors and alternating coverage seat. Phase 1 did not persist live moves, so its ordinary initial boards resume as initial boards; this cannot reconstruct moves that the previous engine never saved.

`repository.advance(sessionId, expectedRevision, action)` replaces Phase 1's proposed caller-supplied checkpoint acknowledgement. The repository computes the pure transition itself and commits the resulting board and next prompt atomically. A caller cannot provide an arbitrary board as a recording completion.

1. Selection/confirmation and each logical transfer persist before becoming visible to the renderer.
2. A recording's blob, metadata, coverage and completion event commit together. The event binds session, participant, item, prompt and operation IDs.
3. On notification or reopening, the coordinator loads the durable event and applies it once through `advance`.
4. An interrupted animation resumes from its already committed logical boundary. It does not attempt to reconstruct a partially completed physical trajectory.
5. Revision conflicts produce a reload/retry state instead of overwriting another tab's newer checkpoint. Generational guards prevent late work from publishing into a different session.

Incomplete and failed attempts remain distinguishable. A failure reason is retained with the attempt where available. Neither failed writes nor interrupted/failed media satisfy coverage. Existing grade storage remains intact and independent from the Congklak winner.

## Capture policy

- Default vocabulary target: 3 seconds; the existing supported range remains 1–30 seconds.
- Supported MIME candidates are negotiated through `MediaRecorder.isTypeSupported`; construction can fall back to browser defaults, and the actual returned MIME type is saved.
- Requests mono input and 32 kbit/s audio where supported. A 2 MiB cap protects against unexpectedly large output; it is not a prediction of actual file size.
- A monotonic deadline controls the countdown and automatic stop. Complete foreground attempts allow up to 50 ms early / 500 ms late against the requested duration. Larger timing deviations remain interrupted attempts.
- The final data event and recorder stop must complete before saving. Encoder finalization and decode validation each have a 5-second timeout. Saved-complete candidates must decode and have an audio duration within −250/+750 ms of the target. This catches empty, corrupt and truncated output without detecting silence or grading speech.
- Denial, missing/muted/ended tracks, unsupported formats, encoder errors, empty output, background interruption and quota failures leave the prompt pending and retryable. Leaving also closes late permission streams.

Browser chunk delivery is not a reliable clock, and the last payload arrives as recording stops; the implementation uses the deadline and final events accordingly. See [MediaRecorder events and options](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder), [dataavailable timing](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/dataavailable_event), and [microphone permission/security requirements](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia). Timing tolerances still need physical-device validation before release.

## Validation performed

- **60 automated tests**: rule fixtures, complete deterministic games with both starting seats, shell conservation, capture/relay/extra turns, sparse sweeps/draws, frame-independent motion endpoints, the original Phase 1 regressions, old-schema migration with retained audio/zero grade, recording lifecycle/errors, wall-clock changes, quota retry, stale callbacks, recovery, and a complete persisted 15-item-per-player session.
- TypeScript, ESLint and an optimized production build pass. Existing large-bundle and stale Browserslist warnings remain; the development build also reports a third-party MediaPipe source-map warning.
- Browser UI: Phase 1 history upgrades successfully; resume shows both names; a stationary pit click selects without hover dependency; confirmation shows the correct named prompt; Escape cancels the quit dialog and returns to the pending prompt. At 844 × 390, the menu and theme controls were checked and an inherited height limit that clipped menu buttons was removed.
- **Real browser media smoke test using generated audio**, a separate database, and the production recording service/controller/repository:

| Target | Measured elapsed | Decoded audio | Blob size | Codec | Playback / reopen / one pickup |
| --- | --- | --- | --- | --- | --- |
| 3 s | 3012.4 ms | 3.000 s | 12,596 bytes | audio/webm;codecs=opus | Passed |
| 6 s | 6008.5 ms | 6.000 s | 24,896 bytes | audio/webm;codecs=opus | Passed |

The smoke test exercises the real encoder, decoder, muted media playback, IndexedDB transactions/reopen and one game advancement without a microphone. It is separate from the application and adds no production bypass. Run it from the project root with `node tests/browser/run-smoke.cjs`, open the printed localhost URL and press **Run 3s and 6s checks**. Output goes into ignored `node_modules/.cache/phonix-fun-smoke`; the test database is `phonix-fun-synthetic-smoke` on its own localhost origin.

Standard checks:

```powershell
npm.cmd test -- --runInBand
npm.cmd run typecheck -- --incremental false
node node_modules/eslint/bin/eslint.js src --ext .ts,.tsx
$env:CI = 'true'
$env:GENERATE_SOURCEMAP = 'false'
npm.cmd run build:check
```

`build:check` writes to ignored `build/`. The nested `dist` worktree is not deployed or modified by this validation.

## Remaining checks and following phases

Physical Android Chrome and iOS Safari tests are still needed for microphone permission/denial, real speech, native codec output, background/lock-screen interruption, timing tolerance and touch/rotation/fullscreen behavior. The generated-stream desktop results do not certify those platforms. A final release must include that matrix and mobile performance measurements from T13/T24.

Phase 3 adds the requested 0–2 teacher score column and autosave workflow, CSV, named audio export and optional QR. The read-only review route is its entry point. The complete tutorial/localization, broader accessibility/loading work and measured graphics tuning remain in their planned phases.
