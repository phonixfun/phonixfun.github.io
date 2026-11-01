# Phase 3 — Teacher assessment and exports

Implemented 2026-11-01. T28, T30 and T32, plus the optional T31 receiver/QR implementation, are delivered. Physical camera scanning, mobile native sharing and spreadsheet-application checks remain release validation; nothing was deployed to the `dist` branch.

## Teacher workflow

The recording review route is now **Penilaian guru**, reached automatically after board play and both players' remaining-word capture, or through **Sesi & penilaian**. Player selection buttons keep the table readable while retaining both players' draft state. Each table contains the instructed text, every associated attempt, and one score selection. The initial score is unset; 0, 1 and 2 are explicit choices. The rubric is displayed above the table. Board results remain separate from pronunciation totals.

Every edit autosaves to IndexedDB with pending/saved/error feedback. Rapid edits are coalesced and serialized, and older acknowledgements cannot replace newer choices. Failed edits remain visible and retryable. Row revisions prevent a stale tab from silently overwriting another teacher's edit. Navigation and finalization wait for unsaved changes; page unload warns when edits are pending. Explicit reload can discard failed local edits after confirmation.

**Selesai menilai pemain ini** checks every assigned item for a grade and a complete saved recording with its audio blob. One player's finalization enables that player's CSV and QR independently. Editing finalized grades returns that player to draft and advances the report revision. New recording attempts also invalidate the affected player's prior finalization. Re-finalization generates a new revision without altering the other player's scores or the board result.

History supports name/school/grade search, coverage and grading status, resume/review, and explicit session deletion. Deletion names the session and both players, warns that evidence and grades are removed permanently, and requires a second action. The repository deletes the roster, prompts, attempts, blobs, grades and last-registration pointer atomically. Revision checks reject stale deletion dialogs. No export or replay deletes evidence.

## Reports, files and storage

`getAssessmentSnapshot` reads session, participants, grades and attempt metadata in one transaction. Exports always begin with this committed snapshot; audio remains lazy. The existing database version 3/session schema 2 remains compatible. Assessment summaries gain an optional `completedAt`; older finalized records fall back to their saved update time.

- **CSV:** one row per assigned item, UTF-8 with BOM and CRLF, quoted fields, preserved Unicode/multiline text, explicit 0–2 scores, and formula-safe text cells. Per the teacher-facing simplification, the only columns, in order, are `session_date`, `assessed_at`, `player_name`, `school_name`, `grade_level`, `theme_id`, `vocabulary_version`, `instructed_text`, `attempt_count`, and `score`. Direct exports, QR receiver downloads and bundled CSVs use this same format. Formula-like strings receive a leading apostrophe for spreadsheet safety; ordinary text is unchanged.
- **Downloads:** filenames contain a sanitized Unicode player name, seat, date and session ID, plus report revision where relevant. Duplicate names remain distinct. CSV preparation offers an ordinary download and a separate file-sharing action when supported; preparing first preserves the user gesture needed by native sharing.
- **Audio:** recordings load only when opened and their playback URLs are revoked when closed, when switching players, or on unmount. Only one clip plays at a time. Individual downloads use MIME-appropriate extensions. Per-player ZIPs group original encoded clips under a named session folder, include all attempt metadata and assigned items in `manifest.json`, and include the finalized score CSV when available. Interrupted/failed attempts stay labeled. Missing referenced audio aborts the bundle rather than silently producing an incomplete backup.
- **Memory:** ZIPs store already encoded audio without recompressing it, fetch one clip at a time and yield between files. A 128 MiB input limit offers per-clip download fallback for unusually large sessions. ZIP generation still needs memory for the output file; this is not a filesystem streaming guarantee.

## QR receiver and deployment

QR carries the same versioned score report used by CSV, including the original item text and attempt IDs/counts, but no audio or local audio URLs. Compact tuples are DEFLATE-compressed and encoded into `#score=1.<base64url>` on the receiver URL. The URL fragment is decoded in the receiving browser; no report upload or shortening service is used.

By default, the receiver is the application's current URL, with query and fragment replaced. Deploy this build to the existing static host to make its receiver available to another device. `REACT_APP_SCORE_RECEIVER_URL` can override the destination at build time if the same receiver is hosted separately. Localhost displays a clear preview-only message. A receiving device needs access to the deployed page; this does not promise offline transfer to an unprepared device.

The receiver has a separate lazy entry and imports no game renderer, repository or microphone service. It validates schema, player/session associations, unique items/attempt IDs, 0–2 scores, text lengths and durations; renders text through React; and offers CSV download. No analytics or error reporting receives the report. The document uses `no-referrer`.

Limits are explicit: 1,800 UTF-8 URL bytes, 64 KiB decoded payload, QR version at most 25 with M error correction, a four-module quiet zone and black-on-white rendering. Decompression is fed in small bounded chunks and stops at the decoded-size limit. Oversized/dense reports show a CSV/share fallback, without dropping rows or truncating names. Limits are implementation budgets, not a claim that every phone scans every generated code.

The implementation uses pinned `qrcode` 1.5.4 and `fflate` 0.8.3; `jsqr` 1.4.0 is a test-only independent decoder. See [QR generator documentation](https://github.com/soldair/node-qrcode), [fflate ZIP/streaming documentation](https://github.com/101arrowz/fflate), [native file-sharing requirements](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share), and [DENSO WAVE capacity guidance](https://www.qrcode.com/en/about/version.html).

## Validation

- 71 automated tests pass, including the 60 Phase 1/2 regressions. New cases cover complete grading/revision/isolation, pending edits, failed saves, conflicts, stale callbacks, explicit zero/unset, Unicode and CSV injection handling, ZIP extraction/manifest/audio identity, missing audio, size limits, QR validation and decompression bombs, and atomic deletion/rollback.
- An independent decoder reads QR pixels for all five current 15-item catalogs using realistic 32-character random identifiers; decoded reports and CSVs match the source.
- TypeScript, ESLint and optimized builds pass. Existing stale Browserslist and large game-chunk warnings remain. The receiver does not load the approximately 1.07 MiB gzip graphics chunk; this is code separation, not a measured mobile-performance claim.
- Production-browser checks on isolated port 3002: explicit zero autosave, player-one finalization with player two still wholly ungraded, revision 31 → 33 after editing/re-finalizing, and reload recovery. Downloaded source CSV, fresh-origin receiver CSV and bundled CSV are byte-for-byte identical. ZIP extraction contains 15 three-second playable WAVs plus the exact player/word manifest. The original development database was not used for these checks.
- Lazy browser audio playback and deletion-dialog cancellation pass. The desktop table was visually checked at 1280 × 720. The browser's requested viewport override did not change its effective dimensions, so narrow portrait/short-landscape layout checks remain pending rather than being reported as passed. The score table includes a narrow-screen scroll hint and keyboard-focusable scroll region; QR height is bounded to the viewport.

Commands from the project root:

```powershell
npm.cmd test -- --runInBand
npm.cmd run typecheck -- --incremental false
node node_modules/eslint/bin/eslint.js src tests/browser/assessment-fixture.ts tests/fixtures --ext .ts,.tsx
$env:CI = 'true'
$env:GENERATE_SOURCEMAP = 'false'
$env:PUBLIC_URL = '/' # local preview; the usual deployment configuration remains unchanged
npm.cmd run build:check
node tests/browser/run-assessment.cjs
```

Open `http://127.0.0.1:3002/__fixture`, create the synthetic fixture, then follow the production UI link. Port 3002 has separate browser storage from the development app on port 3000. It creates synthetic students with silent WAV clips, 15 completed items each, 14 grades for player one, and no grades for player two. The fixture is not imported by the production app. Test output is confined to ignored `node_modules/.cache/phonix-fun-assessment` and `build/`.

## Remaining release checks

Verify physical Android/iOS file downloads, native sharing, microphone playback codecs, camera scan → receiver → CSV on a fresh device, and opening Unicode/multiline/formula-safe CSVs in the target spreadsheet apps. Deploying the updated receiver and measuring camera readability are still required before advertising QR transfer as device-validated. Phase 4 remains responsible for the full tutorial/localization, broader loading/accessibility and mobile polish; Phase 5 owns measured graphics performance.
