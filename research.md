# Research: #212, plugin documentation and two example plugins

Last slice of phase 15 (umbrella #114). SPEC §8.10: "API TypeScript typée et documentée, exemples fournis". SPEC §11.15: "documentation et deux plugins d'exemple".

## What exists after #209, #210, #211

- **Runtime**: `plugins/<id>/manifest.json` in the app's config directory. The files are served by the `userfiles` scheme, so a plugin's relative `import` works, as long as the file was in the approved fingerprint. The entry module is plain ES JavaScript: there is no build step on the app side.
- **API**: `web/src/plugins/api.ts` (`PluginApi`).
  - The registration methods take `unknown` (`commands.register(command: unknown)`, `ui.addHeaderButton(button: unknown)`…), because what a plugin hands over is checked at run time by `plugin_contributions.ts`.
  - The checked *output* types are named (`PluginCommand`, `PluginHeaderButton`…), but an author has no typed *input*: optional `bindings`, `icon`, `enabled`.
  - So no type file is shipped for authors yet. The "typed API" of the SPEC is only half there.
- **Reference text** today: the README's long "Plugin API" bullet in `desktop/README.md`, written for the repository's developers (internal file names, CSP…), not for a plugin author.
- **Docs**:
  - `docs/import.md` is a French user guide (headings, tables).
  - `docs/plan-with-your-agent.md` has an English twin (`.en.md`).
  - Nothing exists for plugins.
- **What a plugin cannot do** (and the docs must say so): create or edit notes (except through `api.editor.view()` on the open note), read other notes, make a network request on the app's behalf, or persist anything but its own `localStorage`. Contributions are fixed after `activate`; there is no unregister.
- **Markdown**:
  - Already built in: alerts `> [!NOTE]`, footnotes, task lists, sub/sup, math, GitHub snippets.
  - Not built in: `==highlight==` (`<mark>`). The sanitizer keeps `<mark>`.
  - A plugin rule runs after the app's rules, its output is sanitized, and it runs locally only.
- **Tests available**:
  - `web/src/test/plugins.ts`: `fakePluginHost()`, `testCodeMirror`, `testApiSource()`.
  - The Rust validator `manifest()` in `desktop/src-tauri/src/plugins.rs` (id = folder, `main` inside the folder, `minAppVersion` semver) can be called from a Rust test on a real folder.

## What #212 has to deliver

1. **A plugin author's guide**:
   - installing (folder, approval, reload, fingerprint changes);
   - the manifest;
   - `activate(api)`, then each part of the API with an example;
   - limits and safety;
   - debugging (Settings › Plugins states, console, notices).
2. **Typed API for authors**: a `.d.ts` describing the inputs (`CommandInput` with optional `bindings`/`enabled`, `HeaderButtonInput` with optional `icon`…).
   - It must stay in step with `api.ts`: a type-level test (assignability both ways) in the web typecheck.
   - Authors use it from JS with `/** @param {import('./calepin-plugin').PluginApi} api */`, or from TS with their own build.
3. **Two example plugins**, plain JS, copyable as they are into `plugins/`. Together they cover the whole API:
   - commands;
   - palette source;
   - CodeMirror extension;
   - Markdown rule;
   - header button;
   - note action;
   - sidebar section;
   - notice;
   - `locale()`;
   - `styles`.
4. **Tests of the examples**:
   - Vitest runs each `activate` against the real `createPluginApi` with a fake host, and checks what it registers and its behaviour (Markdown output, editor decoration, command).
   - A Rust test runs the real manifest validator on both folders.
5. Changelog, README pointer, CLAUDE.md status, issue #114 checklist.

## Open questions

- Language and place of the guide (French like `docs/import.md`, English like the code, or both).
- Which two examples.
- Where the examples and the `.d.ts` live.
