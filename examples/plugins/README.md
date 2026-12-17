# Example plugins

Two plugins for the desktop app, each ready to copy into the app's `plugins/` folder:

- `highlight/` (Surligneur): `==text==` highlighted in the preview and the editor, Cmd/Ctrl+Shift+H to highlight the selection.
- `note-stats/` (Statistiques): words and reading time of a note, snippets inserted at the cursor from the palette or the sidebar.

`calepin-plugin.d.ts` types the plugin API for your editor. Guide: [docs/plugins.en.md](../../docs/plugins.en.md) (français : [docs/plugins.md](../../docs/plugins.md)).

Their tests live in `web/src/plugins/examples/` (Vitest), the manifests are checked by `the_example_plugins_are_valid` in `desktop/src-tauri/src/plugins.rs`, and `web/tsconfig.examples.json` type-checks the JavaScript against the `.d.ts`.
