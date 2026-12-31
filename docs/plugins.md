# Writing a plugin

*[Version française](plugins.fr.md)*

A plugin adds features to the desktop app: commands and their shortcuts, palette entries, editor extensions, Markdown syntax, buttons, menu actions, sidebar sections. It is a local folder holding a `manifest.json` and a JavaScript module. Plugins only work in the desktop app, not in the browser.

> **A plugin can do everything the app can**: read and change your notes, act on your account, read your AI assistant keys. Only turn on code you wrote or trust. This is not a security boundary: the consent you give when turning it on is.

Two example plugins are in [`examples/plugins/`](../examples/plugins/): [Surligneur and Statistiques](#the-two-examples).

## Installing a plugin

1. **Settings › Plugins › Open the plugins folder**. It is the `plugins/` folder of the app's folder, where `<identifier>` is the app's identifier:
   - `~/Library/Application Support/<identifier>/plugins/` on macOS;
   - `%APPDATA%\<identifier>\plugins\` on Windows;
   - `~/.config/<identifier>/plugins/` on Linux.
2. Copy the plugin's folder there. The folder's name must be the `id` of its manifest.
3. **Look again**, then turn the plugin on and confirm.
4. **Reload the app**: plugins run when the app starts.

Turning a plugin on approves **the fingerprint of its files** (SHA-256 over every path and its bytes). If a file changes, appears or goes away afterwards, the plugin stays off until you turn it on again. The same goes for your own plugin while you work on it: each change needs a new approval, then a reload.

States shown in Settings › Plugins:

| State | Meaning |
| --- | --- |
| Off | Never turned on, or turned off by you. |
| On after a reload | Turned on: it runs at the next start. |
| Running | It ran at this start. |
| Running, without its style sheet | Its `styles` could not be loaded. |
| Took too long to start | `activate` took over 10 s: the next plugins did not wait for it. |
| Failed: … | `activate` (or importing the module) threw; its message is shown. |
| Its files changed | Turn it on again once checked. |
| Needs version … | `minAppVersion` is newer than the app. |
| Not a plugin: … | Missing or invalid manifest, with the reason. |

## The manifest

`plugins/<id>/manifest.json`:

```json
{
  "id": "highlight",
  "name": "Surligneur",
  "version": "1.0.0",
  "description": "Optional",
  "author": "Optional",
  "main": "main.js",
  "styles": "styles.css",
  "minAppVersion": "0.1.0"
}
```

| Field | Rule |
| --- | --- |
| `id` | Required. Lower-case letters, digits and dashes, 64 characters at most, the same as the folder's name. |
| `name`, `version` | Required, not empty. |
| `description`, `author` | Optional, shown in the settings. |
| `main` | The entry module, `main.js` by default. A relative path, inside the folder. |
| `styles` | Optional: a style sheet added after the app's. |
| `minAppVersion` | Optional: the oldest app version it runs on (`1`, `1.2` or `1.2.3`). |

The folder holds 1000 files and 50 MB at most. It holds only files and folders (no symbolic link). Files whose name starts with a dot are ignored and never served.

## The entry module

`main` is an ES module whose default export receives the API:

```js
// @ts-check
/** @param {import('../calepin-plugin').PluginApi} api */
export default function activate(api) {
  api.commands.register({ id: 'hello', label: 'Say hello', run: () => api.ui.notify('Hello!') })
}
```

- `activate` is called **once** when each window starts (the main window, presentation included, and each note window). It may be `async`.
- Plugins run one after the other in `id` order, then the user's `init.js` runs. The next one waits for `activate` to finish, or 10 s at most.
- An error thrown in `activate` marks the plugin as failed. What it registered before that stays, and the app goes on.
- A module may import others from its folder (`import { x } from './x.js'`). Nothing else can be loaded: no module from a CDN, no file outside the folder.
- What a plugin registers stays until the next reload: there is no unregistering.

The user's `init.js` (Settings › Custom files) gets the same API when it has a default export, under the identity `init.js`.

Every `id` below follows the manifest's rule (lower-case letters, digits, dashes) and must be unique within the plugin. A label is plain text, cut to 80 characters. What the API receives is checked at once: an invalid object throws a `TypeError` in `activate`.

## The API

### Commands

```js
api.commands.register({
  id: 'wrap',
  label: 'Highlight the selection',
  bindings: ['mod+shift+h'],
  enabled: () => api.editor.view() !== null,
  run: () => { /* … */ },
})
```

- The command shows in the palette (Cmd/Ctrl+K) under its label, and in Settings › Keyboard shortcuts, where the user can change its keys. Its full id is `plugin.<plugin id>.<id>`.
- `bindings` are the default shortcuts, in the app's syntax:
  - `mod` is Cmd on macOS and Ctrl elsewhere;
  - the other modifiers are `ctrl`, `alt` and `shift`;
  - a sequence is written with a space: `g k`.
- A key the app already uses, or a plugin whose id comes earlier, is dropped: the command stays in the palette, without that key. A bare Enter or Tab is refused, and so is Alt+F10, which leads to the editor's toolbars.
- `enabled` says whether the command can run now. If it throws, the command is turned off for the session.

### Palette sources

```js
api.palette.registerSource({
  id: 'snippets',
  name: 'Snippets',
  items: () => [{ id: 'date', label: "Today's date" }],
  choose: (itemId) => { /* … */ },
})
```

- `items()` is read each time the palette opens and must return its list at once (no promise). The list is cut to 200 entries; an entry listed twice under one id shows once.
- The entries are filtered by the palette's search and shown with `name`.

### Editor

```js
const { Decoration, MatchDecorator, ViewPlugin } = api.codemirror.view
api.editor.registerExtension(/* a CodeMirror 6 extension */)
const view = api.editor.view() // the open note's EditorView, or null
```

- An extension must be built with the app's own modules, given in `api.codemirror`: `state`, `view`, `commands`, `language`, `autocomplete`. One built with another copy of CodeMirror is refused at once.
- The syntax tree (`api.codemirror.language.syntaxTree`) cuts a very long paragraph, over 2,000 characters, into several neighbouring `Paragraph` nodes, so that typing in it stays fast.
- The extension also applies to the editor already open.
- An extension can bind keys with `api.codemirror.view.keymap`. The app's shortcuts, the user's changes included, always win: a key of the plugin that is one of them, starts one or begins with one is left out, whatever its precedence, for as long as the conflict lasts. Settings › Keyboard shortcuts tells the user. Keys that are not shortcuts (Tab, Enter, arrows…) can still be handled, but cannot start a sequence.
- `api.editor.view()` gives the editor of the note open in this window, to read its text (`view.state.doc.toString()`) or change it (`view.dispatch(…)`). This is the only way a plugin can change a note.

### Markdown

```js
api.markdown.registerRule((md) => {
  md.inline.ruler.before('emphasis', 'highlight', highlight)
})
```

- The rule receives the app's [markdown-it](https://github.com/markdown-it/markdown-it) parser (version 15). It runs after the app's rules.
- It applies to the preview, the presentation and the HTML export, never to the public page of a shared note: a reader does not have your plugins.
- Its HTML is sanitized like a note's own HTML: no script, style, form or `on…` attribute.
- If a rule throws during a render, the note is rendered again without the plugins' rules, and the error is written to the console. A rule that throws while being installed is announced in a notice, and the others still apply.
- The note's outline, the palette's headings and the cut into slides read the app's own syntax only: a heading made by a rule does not show there.

### Interface

```js
api.ui.addHeaderButton({ id: 'stats', label: 'Statistics', icon: 'hash', run: (note) => { /* … */ } })
api.ui.addNoteAction({ id: 'copy', label: 'Copy the statistics', run: async (note) => { /* … */ } })
api.ui.addSidebarSection({ id: 'snippets', title: 'Snippets', items: () => [/* … */], choose: (itemId) => { /* … */ } })
api.ui.notify('Statistics copied.')
```

- **Header button**: shown in the open note's header, `label` as its tooltip. Pick `icon` from a fixed list: `puzzle` (default), `star`, `bookmark`, `calendar`, `clock`, `link`, `list`, `sparkles`, `wand`, `hash`, `file-text`, `zap`.
- **Note action**: an entry of the note's actions menu, not shown for a note in the trash. The draft is saved before the call.
- **Sidebar section**: foldable. `items()` is read again each time the section is shown or unfolded (200 entries at most). From the keyboard, its list is one tab stop: the arrows, Home and End move through it, and typing the start of a `label` goes to that entry.
- **`notify(text)`**: a notice of a few seconds, prefixed with the plugin's name. Plain text, 200 characters at most. A new notice replaces the previous one.
- `note` is a frozen copy: `{ id, title, body, notebookId, status, pinned }`. `body` is the text being edited. Changing this copy changes nothing: to change the note, go through `api.editor.view()`.

### Language and identity

- `api.locale()` returns the app's language (`fr`, `en`), to pick the plugin's texts.
- `api.plugin` returns `{ id, name, version }`, taken from the manifest.

## Errors

What a plugin's callback throws or rejects with (`run`, `items`, `choose`, `enabled`) is written to the console with the plugin's id. A notice "… could not finish that action" shows, and the app goes on. So to tell the user something failed, just throw or reject.

## Limits

These are the API's limits, not protections: a plugin's code runs in the app's page.

- No unregistering: what is added stays until the reload.
- The API gives no access to other notes: only the note the app hands the plugin, and the open editor. It does not keep a plugin from reading the app's local database.
- A `fetch` to an origin other than the app's fails: the page's security policy blocks it. This is no protection: a plugin can still load an image from anywhere, or call the app's native commands, including those that talk to the server with your session (see the warning at the top).
- To keep data, use `localStorage`. It is shared with the app: prefix your keys with the plugin's id (`highlight:…`).
- The interface texts are yours to provide: pick them with `api.locale()`.

## Types

[`examples/plugins/calepin-plugin.d.ts`](../examples/plugins/calepin-plugin.d.ts) describes the API, with types for what each function accepts.

- **In JavaScript**: copy that file into `plugins/`, next to the plugin folders, then type your module with JSDoc and `// @ts-check` (see the examples). Your editor then checks your calls.
- **In TypeScript**: import the types and build your plugin into an ES module. The CodeMirror and markdown-it types come from your own dev dependencies (`@codemirror/state` and `@codemirror/view` 6, `markdown-it` 15). At run time, always build your extensions with `api.codemirror`.

## Debugging

- Run the app in development (`pnpm desktop:dev` from the repository), then open the window's inspector (right click › Inspect). Plugin errors are written there with their id.
- Settings › Plugins shows a failed `activate` with its message.
- After each change: turn the plugin on again (its files changed), then reload.
- **If a plugin keeps the app from starting**, rename its folder or move it out of `plugins/`, then restart.

## The two examples

Copy a folder of [`examples/plugins/`](../examples/plugins/) into `plugins/`, then turn it on. Together, the two examples use the whole API.

**Surligneur** (`highlight`):
- `==text==` becomes `<mark>text</mark>` in the preview, the presentation and the export, with Markdown allowed inside (Markdown rule);
- the same syntax is coloured in the editor, except in code, as in the preview (CodeMirror extension, syntax tree read with `api.codemirror.language`, `styles.css`);
- **Cmd/Ctrl+Shift+H** highlights the selection, or takes the highlight off (command with a shortcut, `api.editor.view()`).
- The text inside cannot hold a `=`, nor start or end with a space.

**Statistiques** (`note-stats`):
- a header button gives the number of words and characters, and the reading time (230 words a minute), in a notice;
- a menu action copies them to the clipboard;
- a command gives the same figures for the text being edited;
- the palette and a "Snippets" sidebar section insert the date, the time, a separator or a task box at the cursor;
- its texts are in French and English (`api.locale()`).
- Markdown marks and code count as text.
