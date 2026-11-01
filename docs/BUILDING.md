# Building and verifying Phonix Fun

Use Yarn 4.9.4, pinned by `packageManager`, and retain `yarn.lock`. The project uses `node_modules` with a local ignored Yarn cache. Node 20.10.0 was used for this verification.

```powershell
yarn install --immutable
yarn start
```

Routine checks:

```powershell
yarn typecheck
yarn lint
yarn test --runInBand
yarn test:build
yarn gltf:check
yarn shell:check
yarn build:check
yarn bundle:report
```

`build:check` writes to `build/`. It does not publish, modify `dist/`, commit, or push. Set `PUBLIC_URL` for the intended static hosting path. For an isolated local production preview:

```powershell
$env:PUBLIC_URL = "."
yarn build:check
node tests/browser/run-phase4.cjs
```

Open `http://127.0.0.1:3002/__fixture`. This test-only server creates synthetic assessment data and can temporarily fail a model or texture request. Its controls are not included in the product bundle. Port 3002 has independent browser storage from port 3000. Use **Restore assets** after fault checks and stop the server when finished. Camera/microphone and physical-device checks remain a separate release task.

`yarn bundle:report` reports raw/gzip JavaScript file sizes from the fresh build and identifies manifest entrypoints. Lazy chunks are additional costs when their screens load. Do not interpret the entry size as total startup cost or the file report as a frame-rate benchmark.

## Updating dist

`yarn build` builds successfully first, then copies the result to the existing `dist` worktree. The parent repository's `/dist/` ignore rule does not prevent committing/pushing from inside that worktree.

The script validates its build/destination paths, preserves `dist/.git`, backs up the previous generated files, and rolls back if replacement fails. An error leaves a nonzero exit code. A failed rollback leaves its backup path in the error message. Successful builds remove the temporary backup. A hard process termination is not a transactional filesystem operation; retain any reported rollback copy until recovery is complete.

No Git commit or push happens automatically. Inspect the worktree diff before publishing through the existing workflow.

## Static model wrappers and textures

`yarn gltf` regenerates the active static GameBoard wrapper from the template and named mesh definition in `gltf.node.js`; `yarn gltf:check` verifies the wrapper and GLB node name without writing. Add explicit definitions for future static wrappers. ShellPresentation directly validates the `LP_Shell` geometry. GLTF materials are never overridden in a shared cached dictionary.

The runtime currently uses ordinary image textures. The obsolete KTX2 script and dormant loader path were removed. If compression is introduced after profiling, supply/configure its decoder assets and add device coverage at that time.

`yarn shell:build` regenerates `public/meshes/Shell.mobile.glb` from the original shell with the pinned development-only Draco/meshoptimizer tools. `yarn shell:check` verifies deterministic output. The fixed Balanced renderer uses this smaller mesh; the original remains the source for regeneration. The normal map, UVs, instancing, and original asset attribution remain.

## Performance fixture

`yarn perf:serve candidate 3004` builds a minified production-mode fixture and serves it on localhost. Open the printed URL and choose **Run measurements**. The fixture uses the actual renderer, UI, session controller, recorder, and repository, with synthetic students/audio on its own origin. It never requests a microphone. Tests/controls are excluded from the product build; compilation output is under ignored `node_modules/.cache/phase5-*`.

The page prints JSON containing renderer submissions, CPU submission time, recording/encoding checks, pause/resume, capture/sweep/replay, and assessment/export checks. Capture the JSON from the visible results panel. A separate label/port keeps before/after bundles and storage independent. Do not run compilation concurrently with timing measurements. Use a normal foreground browser: the available embedded preview is capped near one animation frame per second even while visible, so its interval/CPU percentiles are diagnostic only, not phone FPS evidence. See [Phase 5](PHASE_5.md) for the recorded comparison and pending physical-device validation.

## Known toolchain notices

The current locked CRA stack reports a TypeScript 5 peer-range mismatch, stale Browserslist data, and a missing MediaPipe source map. The checked source passes TypeScript/ESLint/tests/build. The compilation ESLint cache is disabled because its old shared results persisted across source changes; linting itself remains enabled. Package upgrades and a framework migration are separate decisions.
