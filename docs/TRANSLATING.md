# Translating Phonix Fun

## The file to edit

Edit **[`src/data/locales/id.json`](../src/data/locales/id.json)** for Indonesian wording. This is the single catalog for menus, registration and placeholders, gameplay, recording, assessment, exports, errors, loading screens, accessibility labels, and the illustrated guide. Messages are grouped alphabetically by screen or purpose.

The HTML build inserts `app.javascriptDisabled` into the page as escaped text. This message works even when JavaScript is disabled and always uses the build's Indonesian catalog.

The old `messages.id.json` and the message objects in `lang.tsx` have been replaced. `lang.ts` now contains only locale metadata and selection logic. `guide.ts` contains guide order and references to message keys, not Indonesian copy.

## Keys and values

Change the **value on the right**. Keep the **English key on the left** unchanged:

```json
"registration.namePlaceholder": "Contoh: Siti",
"recording.start": "● Rekam",
"game.pitLabel": "Lubang {pit}, {shells} kerang"
```

Keys are short references to a purpose, not sentences to translate. For example, `registration.namePlaceholder` means the example shown in the empty name input. `errors.microphoneDenied` means the message shown when microphone permission is refused. Developers add or rename keys when introducing new behavior; translators only edit their values.

| Prefix | Where the text appears |
| --- | --- |
| `app`, `menu`, `themes`, `credits` | Title, navigation, themes, and credits roles |
| `common`, `loading` | Shared buttons, labels, and loading states |
| `registration` | Both players' details, seat hints, examples, and registration errors |
| `game`, `graphics` | Board controls, progress, pause/resume, and graphics notices |
| `recording`, `audio` | Capture controls, countdown, and playback |
| `assessment`, `history` | Teacher grading and saved sessions |
| `export`, `qr`, `receiver`, `files` | Export notices, QR receiver, and fallback download filenames |
| `guide` | Children's captions, drawings, image descriptions, and teacher instructions |
| `errors` | User-facing failure messages |

## Variables and writing rules

- Keep variables such as `{playerName}`, `{seconds}`, `{shells}`, and `{revision}` exactly as spelled. You may move them to suit the sentence; do not translate, remove, or invent variable names. Repeating a variable is allowed.
- Full sentences and summaries are translated together. For example, `game.progress` owns the entire recorded-word and shell summary, so you can change its word order.
- Keep children's captions and button text short. Longer teacher instructions live under the corresponding `guide.teacher...`, `guide...Help`, and `guide.board...` entries.
- `...Placeholder` entries are examples, not input values. `...Label` and `...Image` entries can be accessibility text read aloud even when not visible.
- `guide.firstName` and `guide.secondName` are fictional examples. Keep their use consistent. `guide.exampleWord` is an English pronunciation example; its image description (`guide.listenImage`) must describe the same word.
- Developer names and real student/session data are not translated. The pronunciation curriculum remains in `public/data/words.json`; changing UI language does not change the assigned words.
- Preserve valid JSON: double quotes, commas between entries, no comments or trailing commas. Use `\"` for quotes inside a value and `\n` only when a line break is intentional. Values are plain text; HTML is not rendered.
- CSV column identifiers remain the ten agreed English headers. `files` entries are filename fallbacks; keep them short and avoid filesystem punctuation.

## Check and preview

Run:

```sh
npm run translations:check
npm run typecheck
```

The translation check catches duplicate/missing/unused keys, empty values, malformed or mismatched placeholders, unknown literal message references, and raw JSX text/labels. TypeScript also checks message references in guide and form data. These are guards, not a substitute for reviewing the text in context.

Start the app with `npm start`, then inspect the affected screen. Pay attention to small-screen buttons, tutorial drawings, screen-reader labels, and long names. The application currently ships Indonesian only.

## Adding another language (developer setup)

1. Copy `id.json` to a new locale file, retaining every key and named variable; translate the values.
2. Register its key, native display name, short name, and date-format locale in `src/data/lang.ts`.
3. Import the catalog and register it in `src/data/messages.ts`. The typed catalog requires the same message keys.
4. Run the checks and preview with `?lang=<key>`. The supported URL preference takes precedence over the saved preference; invalid keys fall back to Indonesian.

React screens, service messages generated after selection, the initial loading screen, and the QR receiver share the locale selection. Dates use that locale's formatting metadata. Historical recording failure reasons and player-entered data remain the text saved with those records; this migration does not rewrite stored evidence.
