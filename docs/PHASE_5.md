# Phase 5 — measured renderer optimization

Implemented 2026-11-01. Covers the renderer changes in T14–T17 and the available desktop portion of T13. Physical-device profiling and final quality budgets remain open; Phase 6 is not marked complete.

## Delivered changes

- **Demand rendering:** static menus/boards stop after pending updates. Transfers, selection/hover, camera/aspect changes and environment completion request frames. Hidden documents use `frameloop="never"`; returning to the game still follows the existing pause/resume flow.
- **Direct shell animation:** the 98 kinematic shell bodies, unused hand body, fixed physics loop, and Rapier dependency are removed. A presentation-only `ShellMotion` advances the existing transfer paths into an instance buffer. Rotations are computed once. A monotonic clock begins at checkpoint/resume, excluding idle/paused time; a 0.5-second catch-up cap matches the old physics world's cap. Transfer durations, rule ownership, persisted operations, and exactly-once completion remain unchanged.
- **Smaller shell:** The fixed Balanced profile uses a reproducibly generated 776-triangle derivative. The original UVs, normals, normal map, material, and instancing remain; Draco compresses it to 6,184 bytes. The original 2,712-triangle mesh remains as the source asset. Source attribution and derivative notes are retained in `public/meshes/Shell.license.txt`.
- **Inactive targets:** 24-triangle circles replace 96-triangle cylinders. Invisible targets remain raycastable but are not drawn. The visible surface stays at the previous cylinder top, y = 0.0326.
- **Shadows and menus:** the light's shadow camera is fitted around the board instead of its wide default area. Shadow maps update when geometry changes. A dimmed menu background replaces live full-screen blur. Camera views retain their previous snap behavior without CameraControls' update callback.
- **Fixed Balanced settings:** the game always uses the Balanced budget. The quality dropdown and saved-choice state were removed at the user's request; previous local preferences are ignored. No automatic quality oscillation or per-frame LOD switching.

| Profile | DPR cap | Shadows | Shell | Environment |
| --- | ---: | --- | --- | --- |
| Balanced (fixed) | 1.25 | Fitted 512 map | 776 triangles | Forest with fallback |

This is a presentation-layer replacement, not a new game/session architecture. Recording, coverage, grading, ten-column CSV, and repository schemas are unchanged.

## Evidence and its limits

The saved measurements below were captured before the follow-up removal of the quality dropdown, with the candidate using the same Balanced rendering settings that are now fixed. Bundle sizes describe that measured build.

The standalone benchmark uses minified production-mode code, actual renderer/UI/services, synthetic students, generated audio, and separate localhost origins (3003 baseline, 3004 candidate). It is excluded from the application build. Run it using the [build instructions](BUILDING.md).

The available Windows Chrome 156 embedded preview remained near **one animation frame per second**, even when visible and reporting a visible document. Its frame-rate/CPU percentile numbers do **not** establish mobile smoothness or GPU cost. The recorded initial viewport was 844 × 390 for the baseline and 1280 × 720 for the candidate, both at DPR 1; the embedded host can resize between UI operations. Draw/triangle counts are the useful comparison here, with both boards fully visible, but the runs are not matched-resolution timing comparisons. A separate 844 × 390 visual check verified actual DOM/canvas sizing. Resource snapshots are short-run diagnostics, not a leak-free or long-session GPU-memory claim.

| Measure | Before | After |
| --- | ---: | ---: |
| Shell triangles, one pass / 98 shells | 265,776 | 76,048 |
| Submitted triangles, moving board including shadow pass | 549,846 | 169,046 |
| Draw calls, moving board including shadow pass | 20 | 6 |
| Menu render submissions over 5 seconds | 5 (throttled continuous loop) | 0 |
| Recording render submissions over 3 seconds | 3 (throttled continuous loop) | 0 |
| Idle board over 5 seconds | 5 | 1 pending redraw, then idle |
| Shell asset bytes | 17,888 | 6,184 |
| Largest deferred graphics JS chunk, gzip | 1,042,358 | 260,260 |
| All JavaScript chunks, gzip | 1,160,108 | 378,881 |
| Entry JavaScript, gzip | 47,409 | 47,410 |

The moving-board comparison is about **69% fewer submitted triangles** and **70% fewer draw calls**. The total JS reduction is about **67%**. These are work/byte reductions, not an FPS multiplier or measured cold-network load time. Removing Rapier and the unused camera controller drives most of the bundle reduction.

Raw evidence:

- [Before renderer run](PHASE_5_BASELINE.json)
- [After renderer run](PHASE_5_AFTER.json)
- [Bundle before](PHASE_5_BUNDLE_BEFORE.json) / [after](PHASE_5_BUNDLE_AFTER.json)
- [Shell generation counts and source hash](PHASE_5_SHELL.json)

The base source revision is `e931de7`; the candidate is the working-tree implementation documented here. Earlier diagnostic runs that exposed an instance-disposal issue are not the saved candidate result. That issue was fixed and replay rechecked.

## Workflow and correctness checks

- **88 application tests** pass. Seven new motion cases cover 10/30/60/120 FPS timing, exact endpoints, duplicate completion, idle/invalid deltas, checkpoint restoration, pause/resume progression, and remount placement.
- TypeScript, ESLint, production build, and deterministic shell generation check pass. The existing upstream MediaPipe map/Browserslist and CRA TypeScript peer notices remain.
- Generated browser capture with the board present saved a **3,003.4 ms** recording, decoded to **3.000 seconds**, **12,596 bytes**. It used the real recorder/decoder and IndexedDB; no microphone was requested.
- The seven-shell pickup/sow, 42-shell capture, and endgame sweep completed. The capture store held exactly 42 shells, and paused instance matrices stayed unchanged.
- Three repeated mount/replay cycles completed; short resource snapshots were stable within each run. These do not replace prolonged GPU profiling.
- Three synthetic assessments were added to the isolated history. Muted audio playback, CSV generation, and bounded QR generation passed. The teacher review mounted no Canvas.
- Stationary pointer selection still works when targets are initially invisible. The selected highlight redraws on demand, and confirmation opens the correct named recording prompt.
- The initial three-profile implementation rendered correctly and persisted its selection. The subsequent fixed-Balanced change removes the dropdown and preference subscription; those historical profile checks no longer describe a user-facing control.

## Remaining device work

Use representative Android Chrome and iOS Safari devices, including a weaker phone, to measure cold loading, sustained frame-time distributions, GPU time, long-session memory, large relays, teacher scrolling, real microphone capture under load, and battery/thermal behavior. Validate the fixed Balanced settings and record hardware/browser/DPR/build/scenario metadata. Set final supported-device FPS/loading targets from those measurements; the current quality budgets are provisional.

Physical capture/codec interruptions, camera QR transfer, native downloads/sharing, and spreadsheet checks also remain in T24. No deployment, commit, or push was performed; the `dist` worktree was left unchanged.
