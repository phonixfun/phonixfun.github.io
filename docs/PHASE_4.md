# Phase 4 — assets, mobile UX, and maintainability

Implemented 2026-11-01. Covers T18–T23. Physical Android/iOS checks and measured runtime optimization remain Phases 5–6.

## Delivered behavior

### Guide and localization

The main-menu tutorial uses six illustrated Indonesian cards for young children, shown one at a time: registration, opposite seats, pit selection, listening, recording, and finishing. Each card has a short caption, large Previous/Next buttons, and numbered step shortcuts. Lightweight SVG drawings match the board and UI; the illustrated countdown is explicitly an example. There is no automatic slide advance, media download, or microphone use in the guide. The brief tap animation respects reduced-motion preferences.

A separate teacher section has three short steps and a visual 0–2 rubric. Recording/storage advice and the confirmed rules/keyboard controls are available in two collapsed details panels. It retains the distinction between board results and pronunciation scores, and between scores-only CSV/QR and audio backup.

The child-focused revision was checked in the browser at desktop size, 390 × 844 portrait, and 844 × 390 landscape. All six illustrations, step shortcuts, keyboard paging, teacher links/details, and return to menu were checked. TypeScript, lint, and the production build pass. No physical-device check was added by this revision.

The language provider validates query/saved keys with own-property checks, tolerates denied localStorage access, publishes an immutable context value, and updates document language metadata. New gameplay, recording, grading, history, export, guide, and loading messages use the Indonesian catalog in `src/data/messages.id.json`. Source messages are translation keys, with plain-text interpolation. The existing registration/menu vocabulary remains in `src/data/lang.tsx`; no extra language was added. Service diagnostics use the currently shipped Indonesian locale.

### Loading and resources

Graphics are lazy-loaded and have a separate readiness gate. Required models, textures, and physics initialization must commit before pit selection or recording controls become active. Failures offer retry; context loss pauses gameplay and interrupts capture. Retry unmounts consumers before clearing failed loader entries. Retrying optional graphics is disabled during active microphone preparation/capture/finalization/save.

The optional forest environment has an independent error boundary and simple background/lighting fallback. Its failure cannot prevent board interaction. Registration, tutorial, saved history, review, and remaining-word completion do not mount a Canvas. Graphics notices reserve layout space in menus, including on small screens.

Registration tracks vocabulary and database readiness independently. Neither registration nor teacher data access waits for graphics or microphone permission. Renderer-only Draco setup no longer sits in the URL helper imported by forms.

Texture loading is unconditional and uses only requested maps, without white placeholders or unused cube/KTX loading paths. Equivalent configurations share ref-counted clones. Sources remain loader-cache owned; clones and component materials have explicit cleanup, including StrictMode cleanup/setup and abandoned Suspense renders. Vectors are cloned, filtering agrees with mipmap generation, and material parameter/map changes update their owned instance.

The renderer validates `GameBoard` and `LP_Shell` by name rather than choosing the first mesh. Generated wrappers do not mutate shared GLTF materials. Unused Shell/Hole wrappers, their unused material/helper code, and the legacy global modal/listener implementation were removed. Current pit highlights retain their recessed height and independent opacity.

### Mobile layout and controls

Fullscreen and orientation support are handled independently; failed fullscreen requests do not skip orientation handling. Late results cannot move an abandoned session into fullscreen/orientation lock. Resize, orientation, and visual-viewport listeners are cleaned up.

Menus, credits, registration, the guide, grading/history, and recording panels handle narrow portrait and short landscape viewports, dynamic height, and safe-area padding. Board camera distance adapts to aspect ratio. Opposite-seat labels remain rotated. Only gameplay requires landscape.

Keyboard users can expand the pit controls, select a legal pit with its shell count, and confirm with Enter/Space. Buttons have real disabled states, focus remains visible, and icon controls retain accessible names. The themed SVG pause icon is preserved. Countdown visuals use a timer region; screen readers receive phase changes without a live announcement every timer tick.

Quit, deletion confirmation, and QR use one native-dialog component. Escape and native close share dismissal logic, busy deletion cannot be dismissed mid-write, and closing restores the invoking control's focus. Teacher tables retain an explicit, focusable horizontal scrolling region.

### Builds and dependencies

Yarn 4.9.4 is pinned, `yarn.lock` is retained, and the project uses a local cache. Unused direct dependencies and the missing KTX2 script were removed. The GLTF script now generates the active static board wrapper deterministically and checks the required mesh name; `yarn gltf:check` detects drift.

The deployment build compiles and validates output before replacing anything in `dist`. It checks directory paths, preserves the worktree's `.git`, keeps a rollback copy, restores previous files on copy failure, and returns a nonzero exit code on failure. It performs no commit/push. Phase 4 verification used `build:check`; the actual dist checkout was not changed.

Graphics, guide, assessment/history, and audio/QR export code have separate load boundaries. See [build commands](BUILDING.md) and [fresh bundle measurement](PHASE_4_BUNDLE.json). Bundle byte counts are not a mobile performance benchmark.

## Validation

- 81 application tests pass, including new readiness/retry, independent registration readiness, texture ownership/filtering, restricted language storage, dialog cleanup/focus, and fullscreen-race cases.
- Three deployment-script tests pass: compile failure preserves output, successful replacement preserves worktree metadata/removes stale assets, and copy failure restores the previous output.
- TypeScript, ESLint, deterministic wrapper check, production build, and immutable Yarn install pass. A separate empty verification checkout also installed from package.json and yarn.lock with --immutable --mode=skip-build; its temporary node_modules were then removed.
- Browser checks use synthetic data on isolated port 3002, separate from the development sessions on port 3000. No microphone recording or user-session deletion was needed.
- Verified 390 × 844 portrait, 844 × 390 short landscape, and 1280 × 720 desktop layouts. Checked actual DOM viewport dimensions, not just the requested override.
- Portrait guide and registration fit without page-level horizontal overflow. The teacher table scrolls horizontally in its focusable region; review has no Canvas.
- Deliberately failed the board model and wood texture with HTTP 503. Menus/forms remained accessible; gameplay stayed blocked; restoring the asset and pressing Retry recovered the existing session.
- Keyboard pit selection/confirmation reached the correct named recording prompt. Pause → Escape restored focus to the pause button. Portrait rotation paused gameplay with a visible landscape instruction and disabled Resume.
- Registration, teacher data, and score/export regressions remain covered by the existing tests. CSV retains exactly the ten teacher-requested columns.

## Remaining verification and limitations

Physical Android Chrome/iOS Safari fullscreen, orientation, safe areas, native microphone codecs/interruption, camera QR scanning, sharing/downloads, and spreadsheet-app checks remain pending. Desktop viewport emulation is not physical-device evidence.

Texture ownership is covered by lifecycle tests; prolonged GPU memory/resource profiling on real devices remains T13/T24. Demand rendering, shell geometry reduction, and quality tuning remain Phase 5. T16 was updated to profile the current kinematic presentation instead of the removed rope/contact/CCD implementation.

The pinned CRA toolchain still reports the existing TypeScript 5 peer-range mismatch, stale Browserslist data, and a missing upstream MediaPipe source map. Type checking, tests, and production compilation pass; no framework/toolchain migration or warning suppression was included.

The optional forest fallback is implemented; the injected network-failure browser checks specifically exercised required model/texture loading. Full QR deployment and real camera transfer were not part of Phase 4.
