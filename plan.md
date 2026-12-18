# Plan: plugin documentation and two example plugins (#212, phase 15, SPEC §8.10, §11.15)

Based on `research.md`. Decisions taken (2026-12-18):
- The guide is in French and English: `docs/plugins.md` and `docs/plugins.en.md`.
- The two examples are **Surligneur** (`highlight`) and **Statistiques** (`note-stats`).

Branch `claude/212-plugin-docs`, created from `claude/211-plugin-api`, since it needs the #211 API. The draft PR targets `claude/211-plugin-api`; GitHub moves it to `main` when #215 is merged.

## 1. Layout

```
examples/plugins/
  calepin-plugin.d.ts        # the typed API for authors (copied next to a plugin)
  highlight/
    manifest.json
    main.js
    markdown.js              # the ==mark== rule
    editor.js                # decoration + wrap command
    styles.css
  note-stats/
    manifest.json
    main.js
    stats.js                 # words, characters, reading time (pure)
    snippets.js              # date, time, separator, task box (pure)
    texts.js                 # fr / en texts
docs/plugins.md, docs/plugins.en.md
```

Each example is plain JavaScript, `// @ts-check`, typed through JSDoc: `/** @param {import('../calepin-plugin').PluginApi} api */`. A folder is copied into `plugins/` as it is; the guide says to copy `calepin-plugin.d.ts` one level up (next to the plugin folders) or to adjust the path. Relative imports between a plugin's files work, since `userfiles` serves every approved file of the folder.

## 2. `examples/plugins/calepin-plugin.d.ts`

The author's view of `web/src/plugins/api.ts`.
- **Inputs** are typed where the app takes `unknown`:

```ts
import type { Extension } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import type MarkdownIt from 'markdown-it'

export type PluginIcon = 'puzzle' | 'star' | /* … the 12 names */ 'zap'
export interface PluginNote { readonly id: string; readonly title: string; readonly body: string;
  readonly notebookId: string; readonly status: string; readonly pinned: boolean }
export interface PluginListItem { id: string; label: string }
export interface CommandInput { id: string; label: string; bindings?: string[];
  run(): unknown; enabled?(): boolean }
export interface PaletteSourceInput { id: string; name: string;
  items(): PluginListItem[]; choose(itemId: string): unknown }
export interface HeaderButtonInput { id: string; label: string; icon?: PluginIcon; run(note: PluginNote): unknown }
export interface NoteActionInput { id: string; label: string; run(note: PluginNote): unknown }
export interface SidebarSectionInput { id: string; title: string;
  items(): PluginListItem[]; choose(itemId: string): unknown }
export interface PluginApi { readonly plugin: {…}; locale(): string;
  readonly commands: { register(command: CommandInput): void } … readonly codemirror: PluginCodeMirror }
export type ActivatePlugin = (api: PluginApi) => void | Promise<void>
```

- Each member gets a short TSDoc: limits (80 / 200 characters, 200 items, id pattern) and what happens when a callback throws.
- For an author working in TS, the CodeMirror and markdown-it types come from their own `devDependencies`. The guide gives the versions the app ships (`@codemirror/state` 6.x, `@codemirror/view` 6.x, `markdown-it` 15), and says an extension must still be built with `api.codemirror`, never with another copy.
- **Kept in step with the app** by `web/src/plugins/author_types.spec.ts`. It is checked by the web typecheck and also run by Vitest:
  - the app's `PluginApi` is assignable to the author's (`unknown` parameters accept the typed inputs);
  - `PluginNote`, `PluginListItem` and `PluginIcon` are mutually assignable with the app's;
  - typed inputs (every optional field set) pass `createPluginApi` at run time.
  - The type checks use `expectTypeOf` from Vitest.

## 3. Example 1: `highlight` (Surligneur)

`manifest.json`: `{ "id": "highlight", "name": "Surligneur", "version": "1.0.0", "description": "…", "author": "Calepin Notes", "main": "main.js", "styles": "styles.css", "minAppVersion": "<app version>" }`.

- `markdown.js`: `highlightRule(md)` adds the inline rule `highlight` before `emphasis`.
  - `==text==` on one line, not empty, not starting or ending with a space, is parsed as inline content between `mark_open` and `mark_close`: `**bold**` works inside.
  - `\==` stays literal. Code spans are untouched, since `backticks` runs first.
- `editor.js`:
  - `highlightDecorations(cm)`: a `ViewPlugin` over `cm.view.MatchDecorator(/==(?=\S)[^=\n]*?\S==/g)` that adds `cm-plugin-highlight`. The same pattern sits in `markdown.js`, exported once.
  - `wrapSelection(view)`: `changeByRange` wraps every selection in `==…==`. An empty selection inserts `====` with the cursor in the middle. A selection already wrapped is unwrapped.
- `main.js`:

```js
// @ts-check
import { highlightRule } from './markdown.js'
import { highlightDecorations, wrapSelection } from './editor.js'

/** @param {import('../calepin-plugin').PluginApi} api */
export default function activate(api) {
  const french = api.locale().startsWith('fr')
  api.markdown.registerRule(highlightRule)
  api.editor.registerExtension(highlightDecorations(api.codemirror))
  api.commands.register({
    id: 'wrap',
    label: french ? 'Surligner la sélection' : 'Highlight the selection',
    bindings: ['mod+shift+h'],
    enabled: () => api.editor.view() !== null,
    run: () => { const view = api.editor.view(); if (view) wrapSelection(view) },
  })
}
```

- `styles.css`: `mark` in the preview, presentation and export, plus `.cm-plugin-highlight` in the editor, built on the app's colour variables, with a dark variant. I'll check which variables exist in `web/src/style.css` while implementing.
- `mod+shift+h` is not used by the app today (checked). If the app takes it one day, it is dropped as #211 does, and the guide says so.

## 4. Example 2: `note-stats` (Statistiques)

`manifest.json`: id `note-stats`, name `Statistiques`, `main.js`, no styles.

- `stats.js`:
  - `noteStats(body)` returns `{ words, characters, minutes }`.
  - Words are counted with `Intl.Segmenter(undefined, { granularity: 'word' })` (`isWordLike`), so French elisions and CJK count right.
  - Characters exclude line breaks. Minutes = `ceil(words / 230)`, at least 1 when there are words.
  - Front matter and code are counted as plain text, which keeps it simple; the guide says so.
- `snippets.js`: `snippets(texts, now)` lists today's date (`toLocaleDateString(locale)`), the time, a `---` separator and a `- [ ] ` task box.
  - `insertSnippet(view, text)` replaces the selection.
- `texts.js`: `texts(locale)` returns the French or English strings (fallback English), with `{words}`-style formats.
- `main.js`:
  - `api.ui.addHeaderButton({ id: 'stats', label, icon: 'hash', run: (note) => api.ui.notify(summary(noteStats(note.body))) })`;
  - `api.ui.addNoteAction({ id: 'copy', label, run })`: copies a Markdown line `> 412 mots · 2 min de lecture` with `navigator.clipboard.writeText`, then sends a notice. If the copy is refused, the error is thrown, so the app shows its own "could not finish" notice;
  - `api.commands.register({ id: 'show', label, enabled: () => api.editor.view() !== null, run })`: the stats of the text being edited, in a notice;
  - `api.palette.registerSource({ id: 'snippets', name, items, choose })` and `api.ui.addSidebarSection({ id: 'snippets', title, items, choose })` share one list. `choose` inserts at the cursor of the open editor, or sends a notice "open a note first".

Together, the two examples use every part of the API:
- `commands`, `palette`;
- `editor.registerExtension`, `editor.view`;
- `markdown`;
- `ui.addHeaderButton`, `ui.addNoteAction`, `ui.addSidebarSection`, `ui.notify`;
- `locale`, `codemirror`, `styles`.

## 5. Guide: `docs/plugins.md` (FR) and `docs/plugins.en.md` (EN)

These are written for a plugin author: no repository internals. Sections:

1. **What a plugin is.** Desktop app only. It runs with everything the app can do, so the guide states the safety warning plainly.
2. **Install a plugin.**
   - Steps: Settings › Plugins › open the folder, copy, turn it on, confirm, reload.
   - Any changed file turns the plugin off until it is approved again.
   - The guide lists the states shown in the settings.
3. **The manifest**: the table of fields, rules and defaults; `minAppVersion`; the 1000 files / 50 MB limit; no dot files.
4. **`activate(api)`**:
   - called once, may be async, 10 s before the next plugin starts;
   - what it throws marks the plugin failed;
   - plugins run in id order, then `init.js`, which gets the same API.
5. **The API, part by part.** One short example each:
   - commands (binding syntax `mod+shift+k`, sequences `g k`, taken keys dropped, customisable in Settings › Shortcuts);
   - palette sources;
   - editor (`api.codemirror` only, `api.editor.view()`);
   - Markdown (runs after the app's syntax, sanitized output, local renders only, never on the shared page; outline and slides ignore it);
   - interface (icons list, limits, `note` is a frozen copy, saved first for a note action);
   - notices;
   - `locale()`.
6. **Limits**: no unregister, no access to other notes, no network on the app's behalf, `localStorage` only for persistence (shared with the app's origin, so prefix keys with the plugin id).
7. **Types**: `calepin-plugin.d.ts`, with JSDoc (JS) or TS plus your own build.
8. **Debugging**:
   - the developer console (`pnpm desktop:dev`, or the webview inspector);
   - failure states and notices;
   - if the app no longer starts: remove the folder or rename it, then restart.
9. **The two examples**: what each one shows and how to try it.

Links:
- `desktop/README.md`: one line pointing to `docs/plugins.md` from the "Plugin API" bullet. The internal details stay in the README.
- `examples/plugins/README.md`: three lines (what is here, link to the guide).

## 6. Tests

- **Vitest**, `web/src/plugins/examples/` (new folder, mirror specs):
  - `highlight.spec.ts`:
    - the rule renders `==a **b**==` to `<mark>a <strong>b</strong></mark>` through `renderMarkdown` with the plugin's rules (the real pipeline, sanitized);
    - `== a ==`, `====`, `\==x==` and `` `==x==` `` are left alone;
    - the decoration marks the ranges in an `EditorState` / `EditorView` built with `testCodeMirror`;
    - `wrapSelection` wraps, unwraps and handles an empty selection;
    - `activate` against `createPluginApi` + `fakePluginHost` registers one rule, one extension and the command `wrap` with `mod+shift+h`.
  - `note-stats.spec.ts`:
    - `noteStats` on empty text, French with elisions, code, and multiple spaces;
    - the `snippets` list with a fixed `now` and locale;
    - `texts` falls back to English;
    - `activate` registers the header button, note action, command, palette source and sidebar section;
    - the header button sends the expected notice;
    - `choose` with no editor sends the "open a note" notice;
    - `choose` with an editor inserts at the cursor;
    - the note action writes to a mocked clipboard.
  - `author_types.spec.ts` (§2).
  - Importing the examples' JS from TS: a typed cast of a dynamic `import()`. If that does not resolve, `allowJs` is added to a dedicated tsconfig, but not to `tsconfig.app.json`.
- **Typecheck of the examples themselves**:
  - `web/tsconfig.examples.json` (`allowJs`, `checkJs`, `noEmit`, `include: ["../examples/plugins/**/*"]`), added to web's `typecheck` script.
  - This proves that the `.d.ts` and the JSDoc-typed examples agree.
- **Rust**: `plugins.rs` test `the_example_plugins_are_valid`.
  - For both folders under `CARGO_MANIFEST_DIR/../../examples/plugins`, `manifest()` is valid with the id equal to the folder, and `contents()` is within limits.
  - That way the examples can never drift from the real validator.
- **Lint and format**:
  - Web's eslint config only covers `web/`. The examples are formatted with prettier (from `web/`, explicit paths).
  - Making eslint cover `examples/` would mean a new package or config. Not done; the typecheck covers correctness.
- **No Playwright**: this is desktop only, as with #209 to #211.
- A manual check in `pnpm desktop:dev` (copy the two folders, approve, use them) goes on the PR checklist for the user. I will not install or approve them myself.

## 7. Docs and status

- `docs/changelog/2026-12-18-HHMM-plugins-doc-exemples.md` (French).
- `CLAUDE.md`: #212 done, pending approval. Phase 15 is complete.
- PR body: `Closes #212`. Covered: SPEC §8.10 items for the documented typed API and the provided examples. Phase 15 complete. Update issue #114's checklist.

## Trade-offs

- **Hand-written `.d.ts` rather than generated from `api.ts`.** The app's types take `unknown` on purpose, and generating author types would need a tool for very little. The assignability test catches drift.
- **Examples in `examples/` at the root rather than `desktop/`.** They are user material, not app code, and the root is where an author looks.
- **`note-stats` holds snippets as well as stats.** That was the choice made, so one example covers the palette and the sidebar without a third plugin.

**Don't implement yet.**

## Todo

- [x] `examples/plugins/calepin-plugin.d.ts` with TSDoc
- [x] `author_types.spec.ts` (types both ways + runtime inputs)
- [x] `highlight/`: manifest, markdown.js, editor.js, main.js, styles.css
- [x] `highlight.spec.ts`
- [x] `note-stats/`: manifest, stats.js, snippets.js, texts.js, main.js
- [x] `note-stats.spec.ts`
- [x] `web/tsconfig.examples.json` + typecheck script
- [x] Rust test `the_example_plugins_are_valid`, `cargo test` + `cargo clippy`
- [x] `docs/plugins.md` (FR) and `docs/plugins.en.md` (EN)
- [x] `examples/plugins/README.md`, `desktop/README.md` pointer
- [x] Changelog, CLAUDE.md status
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`
- [x] Commit, push, draft PR (base `claude/211-plugin-api`), issue #114 checklist
