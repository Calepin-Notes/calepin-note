# Desktop app (Tauri 2)

The same SPA as the web app, bundled in a native window with Tauri 2
(SPEC §8.10). First slice of phase 14: one window, the app icon and a macOS
disk image (`.dmg`). The rest of §8.10 is tracked in issues #105 to #118.

## How it works

- The SPA is built in `desktop` mode (`web/vite.config.ts`) into
  `desktop/dist` and shipped inside the app: it opens without a network, and
  the notes live in the app's own WebKit storage (IndexedDB).
- API calls do not leave from the webview. `web/src/api/transport.ts` hands
  them to the app's `api_fetch` command (`web/src/api/native_fetch.ts`, Rust
  side in `src-tauri/src/server_api.rs`, issue #113). The request is one
  binary message (4-byte length, JSON head, raw body), so files travel as
  they are. The command answers the response's head as soon as the server
  sent it; the body follows on a Tauri channel, chunk by chunk as raw bytes,
  so a long-lived stream (the real-time `text/event-stream`) works. An
  aborted request or a cancelled body stops it on the native side
  (`api_fetch_cancel`); a page that reloads or a window that closes stops
  all of its own. The SPA gives a path, never a URL: the native side adds
  the server's origin (`plugins.server.origin` of the generated
  configuration), refuses any path that would leave it and follows no
  redirect.
- The server's cookies stay on the native side (`src-tauri/src/session_jar.rs`):
  the webview never sees the session cookie. The answers it gets keep only
  the `XSRF-TOKEN` cookie, from which the CSRF token is read (also on WebKit
  before Safari 17, which has no `getSetCookie()`).
- The session cookie is kept between launches in the **system's keychain**
  (`src-tauri/src/keychain.rs`, crate `keyring-core`; service = the app's
  identifier, account `session-cookies`), never in a file:

  | System  | Store                                           | Crate                               |
  | ------- | ----------------------------------------------- | ----------------------------------- |
  | macOS   | Keychain                                        | `apple-native-keyring-store`        |
  | Windows | Credential Manager, not roaming                 | `windows-native-keyring-store`      |
  | Linux   | Secret Service (GNOME Keyring, KWallet…), D-Bus | `zbus-secret-service-keyring-store` |

  Windows holds 2560 bytes in a credential: a longer secret is cut into
  numbered ones (`session-cookies`, `session-cookies#1`…), with a fingerprint
  so that a save cut short is never read back. A Linux session without a
  Secret Service keeps the secrets in memory: the app asks to sign in again
  at each launch. The item is rewritten when the cookies change (sign-in,
  sign-out, new session) and on exit; it is deleted when no persistent
  cookie is left (sign-out, session expired by the server). The plain
  `.cookies` file of the earlier versions (`tauri-plugin-http`'s jar, in the
  app's cache directory) is deleted at startup. Until the app is signed
  (#115), each new build has another ad hoc signature: macOS may ask once
  for the keychain password after an update ("Always Allow" stops it).
- The AI assistant's provider keys (issue #111, `src-tauri/src/assistant_keys.rs`)
  are kept in the system's keychain too, one item per account (account
  `assistant-keys:<user id>`, the keys as a JSON object), never in the
  webview's storage. The SPA reads them when an account opens, writes them
  when one changes and deletes the item on sign-out with local data erased
  (`web/src/composables/useKeychainRef.ts`); keys an earlier version left in
  `localStorage` move to the keychain at the first launch. The main window
  may read, save and forget them (`assistant_keys_*` commands), a note
  window only read them. Without a keychain (a Linux session with no
  Secret Service) the commands answer `no_keychain` and the keys stay in the
  webview's storage, as in the web app.
- The AI assistant's calls to its provider (issue #136,
  `src-tauri/src/provider_api.rs`) leave from the native side too, through
  the `assistant_fetch` command (`nativeProviderFetch` in
  `web/src/api/native_fetch.ts`): same framed message and streamed body as
  `api_fetch`, a full URL instead of a path, given up with
  `api_fetch_cancel`. The webview's CSP lets no provider in, and a provider
  without CORS headers (Ollama, LM Studio, an address of the user's own)
  answers there too. Only HTTPS, or plain HTTP on this device, GET and POST,
  no credentials in the URL; no cookie goes out or comes back, redirects
  are not followed, a connection that does not open within 10 s fails.
  Each call is held to the configured provider's base address on both
  sides (issue #205): the SPA checks it (`withinBase` in
  `web/src/helpers/assistant_settings.ts`), and each window declares it to
  the native side with `set_assistant_provider`
  (`web/src/helpers/desktop_provider.ts`, from the assistant store when the
  settings load or change); `assistant_fetch` then refuses any URL outside
  it (another origin, so another port of this device, or a path outside
  the base), and every call before a base is declared. One base per
  window, forgotten when its page reloads or it closes. This raises the bar, it is not a
  security boundary: a script injected into the webview could declare
  another base too.
- A token the server no longer accepts gets a
  `403 E_BAD_CSRF_TOKEN` carrying a fresh one, and the request is sent once
  more. No CORS opening, same cookies.
- The app is built **for one server**: `VITE_SERVER_URL` at build time, else
  `http://localhost:3333` for `desktop:dev` and `https://<brand.domain>` for
  `desktop:build`. The webview may only reach that server (capability in
  `scripts/tauri_config.mjs`).
  Plain `http://` is accepted for a local server only (`localhost`,
  `127.0.0.1`, `[::1]`); any other host must be `https://`.
- `src-tauri/tauri.conf.json` is generated from `shared/src/brand.ts` by
  `scripts/tauri.mjs` and is not versioned: never edit it, change
  `scripts/tauri_config.mjs`.
- The app updates itself without a word (`src-tauri/src/updates.rs`, issue
  #116, `tauri-plugin-updater`). 30 s after the launch, then every 6 h, it
  reads `latest.json` in the latest release of `brand.downloadsRepository` and downloads a newer
  version to `updates/` in its cache directory. Quitting installs it; if the
  app was killed instead (computer turned off), the next launch installs it
  and starts the app again. Packages are signed, and the signature covers the
  version (`requireSignedVersion`). Each download is tried once. Not updated:
  a `.deb` (it would ask for a password, #284), an app its user cannot write
  to, and any build made without `DESKTOP_UPDATE_PUBLIC_KEY` and
  `TAURI_SIGNING_PRIVATE_KEY`, so every local one. The webview gets no
  `updater:*` permission.
- Installed from the `.deb`, the app only says that a newer version is out
  (issue #284). At the same pace, the native side reads the same
  `latest.json`, downloads nothing, keeps the version (`available_package`
  command, main window only) and emits `updates:package-available`. The feed
  has no entry for the `.deb`; the updater falls back on `linux-x86_64`, of
  which only the version is used. The notes screen then shows a card
  (`web/src/components/app/PackageUpdateNotice.vue`) with the link to
  `brand.desktopDownloads.deb`, opened in the system's browser. Closing it
  silences that version on this device. A check that fails (offline) shows
  nothing and is tried again 6 h later.
- An icon in the system tray (menu bar on macOS) keeps the app running
  (`src-tauri/src/tray.rs`, issue #106). A left click shows or hides the
  window; its menu has show/hide, new note and quit. Closing the window
  only hides it: quit from the tray menu (or Cmd+Q on macOS; a click on the
  Dock icon brings the window back). "New note" runs the SPA's `note.new`
  command through the `tray:new-note` event, on the notes screen.
- Cmd+Shift+N (Ctrl+Shift+N elsewhere) opens a new note in its own window
  (`src-tauri/src/note_window.rs`, issue #107): the SPA creates the note,
  then calls the `open_note_window` command (async: creating a window in a
  synchronous command deadlocks on Windows). The window loads the same SPA
  on `/note-window/<id>` (`/note-window` alone creates a note in the default
  notebook: the entry point for the tray and global shortcuts,
  `note_window::request`). Its label is `note-<id>`, matched by the
  `note-*` capability. Same origin, so same IndexedDB, `localStorage` and
  session (the native cookie jar is the app's); each window syncs
  like a browser tab, the Web Lock of the sync letting one cycle run at a
  time. Closing a note window closes it for good, the app and the main
  window stay as they are.
- The tray menu's labels are the SPA's `web/src/locales/<locale>/desktop.json`,
  compiled into the binary. The menu starts in English, then
  follows the SPA's (`set_tray_locale`, an app command declared in
  `src-tauri/build.rs` and granted in the capability).
- On Linux the tray goes through D-Bus (StatusNotifierItem, `linux-ksni`):
  it needs a desktop that shows such icons (KDE, Xfce; GNOME with the
  AppIndicator extension). When the icon cannot be created at all, closing
  the window quits.
- Single instance (`tauri-plugin-single-instance`, registered first): a
  second launch brings the running app's window back, even hidden, and
  exits. On Linux it goes through D-Bus too (`org.<identifier>.SingleInstance`;
  a Snap or Flatpak package must declare that name).
- Global shortcuts (`src-tauri/src/shortcuts.rs`, issue #105), active even
  when the app is in the background or its window hidden:

  | Shortcut (macOS / Windows, Linux)     | Action                  |
  | ------------------------------------- | ----------------------- |
  | Cmd+Shift+Space / Ctrl+Shift+Space    | Show or hide the window |
  | Cmd+Option+Shift+N / Ctrl+Alt+Shift+N | Quick note              |

  Show/hide hides the window only when it is in front with the focus; a
  window behind another app's, minimized or hidden is brought to the front.
  Quick note opens a new note in its own window (`note_window::request`,
  issue #186), as Cmd/Ctrl+Shift+N does, and brings the app to the front;
  the main window stays shown or hidden as it was. The tray's "New note"
  item still opens the note in the main window.
  They are fixed (SPEC §8.10 asks for no setting) and stay clear of the
  SPA's own shortcuts (`mod+alt+n` is its "New note"). While the app runs,
  other apps no longer receive these keys.

- The shortcuts are registered by the native side alone: the webview gets
  no `global-shortcut:*` permission. One another app already holds is
  skipped (logged on stderr) and the app runs without it; the tray menu shows
  each working shortcut next to its item, so a missing one is visible there.
  On Windows, Ctrl+Alt is also AltGr: on a keyboard layout where
  AltGr+Shift+N types a character, the quick-note shortcut takes it. On
  Linux the plugin goes through X11: under Wayland the shortcuts only fire
  while an X11 (XWayland) window has the focus, if at all.
- Real-time signals (issue #112): a browser `EventSource` cannot leave
  through the native transport, so `web/src/api/realtime.ts` hands
  `@adonisjs/transmit-client` an `eventSourceFactory` and an
  `httpClientFactory` that go through the transport. The SSE stream is a GET
  read chunk by chunk from the response body `api_fetch` streams
  (`web/src/api/transport_event_source.ts`, an `EventSource` look-alike that
  parses `text/event-stream` and reconnects after 3 s); the subscribe and
  unsubscribe POSTs carry the CSRF header like any other. A change made on
  another device triggers a sync within a second, the periodic pull stays as
  a safety net. Closing the stream aborts the GET, which stops it on the
  native side (`api_fetch_cancel`).
- URL scheme (`src-tauri/src/deep_link.rs`, issue #108): `brand.urlScheme`
  is registered with the system (`tauri-plugin-deep-link`; key
  `plugins.deep-link.desktop.schemes` of the generated configuration, which
  the bundler writes to the `.dmg`'s Info.plist), so `calepin://note/<id>`
  opens that note in the main window, whether the link starts the app or
  reaches it while it runs. On macOS the system hands the link over through
  an "open URLs" event (only for an app installed in `/Applications`, not a
  `desktop:dev` run); on Windows and Linux it is the argument of a second
  launch, which the single-instance plugin (feature `deep-link`) forwards to
  the running app; Linux (and a Windows development run) registers the scheme
  at run time. Each link is checked natively: the app's scheme, host `note`,
  one segment that is a note id (letters, digits, dashes, at most 64), no
  user, port or query; a fragment (`#L12`) is ignored. Anything else is
  logged on stderr and dropped. The webview is never navigated to the link:
  the id waits in the native state, the main window is shown and gets the
  `deep-link:open-note` event, then takes the id with the
  `take_deep_link_note` command (main window only) and opens the note
  (`web/src/composables/useDeepLinkNote.ts`, mounted in the signed-in
  layout; the id is checked again there). A link that arrives before the
  SPA listens (cold start, sign-in page) is taken once the local library is
  open. A note this account does not have leaves the editor on its empty
  state. The webview gets no `deep-link:*` permission.
- Dragging a note (or the checked notes) out of the list drops a Markdown
  link to each, `[Title](calepin://note/<id>)`, one per line, as
  `text/plain` (issue #108); it works in the web build too, where the link
  is just text. No `text/uri-list`: a terminal given a URL pastes the bare
  URL instead of the Markdown link. Inside the app the same drag still moves
  the notes onto a notebook.
- Files dropped on the editor or on the import zone (issue #468). macOS and
  Windows give the page real files. WebKitGTK hides them from it on purpose
  (a page could otherwise write a `file://` address in a drag of its own and
  have the file read), so on Linux only `src-tauri/src/file_drop.rs` notes the
  dropped paths from GTK's own signals. The page still gets its `drop` event,
  without files: it then calls `take_dropped_files`, which lists what was just
  dropped on this window, and `read_dropped_file` with the number a listed file
  was given. It never names a path. A drag that started in the app is ignored,
  links inside a dropped folder are not followed, a file must still be the one
  that was listed, at most 500 MB. The two commands are granted by the
  `file-drop` capability, on Linux only; the page's side is
  `web/src/helpers/desktop_file_drop.ts`. Once a WebKitGTK gives the files to
  the page again, the page reads them itself and these commands stay unused.
- Cmd+Shift+P (Ctrl+Shift+P elsewhere, also in the palette) presents the
  open note (issue #110): the SPA saves the draft and shows `/present/<id>`
  over the main window, the note cut into slides at its top-level `#` and
  `##` headings (`web/src/markdown/slides.ts`). Arrows, Space, Page Up/Down,
  Home and End move, Escape goes back to the note (Enter and Space on a
  focused button stay that button's); the slide shown is kept in
  `?slide=`. A note link on a slide opens that note; the layout's header and
  banners leave the page meanwhile. The window goes full screen while presenting
  (`core:window:allow-set-fullscreen`, main window only) and leaves it after,
  unless it already was. The route also works in a browser tab (Fullscreen
  API), but the command is only offered in the desktop app.
- A local HTTP server for scripts and automations (issue #109), off by
  default: Settings › Local server turns it on, picks its port (46110 unless
  changed, 1024 to 65535) and shows its token. It listens on `127.0.0.1`
  only, while the user is signed in. `src-tauri/src/local_api.rs` (axum) is
  a guard and a relay: it refuses a `Host` other than `127.0.0.1:<port>` or
  `localhost:<port>` (DNS rebinding), any request with an `Origin` (a web
  page), a missing or wrong `Authorization: Bearer <token>` (compared in
  constant time) and a body over 32 MiB, then hands the request to the main
  window (`local-api:request` event). The SPA answers from the local data
  (`web/src/composables/useLocalApi.ts`): reads from Dexie, writes with
  their outbox entries like edits on screen, so a script works offline and
  its changes sync later. No answer within 15 s gives a 503. The token (32
  random bytes, hex) is kept in the system's keychain (item `local-api-token`),
  in memory on a system without one; a new token counts from the next request on, without a restart. The
  `local_api_*` commands are granted to the main window only. Routes, the
  actions of the MCP tools (JSON, `{"error":{"code":…}}` on failure):

  | Route                                                                | MCP tool                                               |
  | -------------------------------------------------------------------- | ------------------------------------------------------ |
  | `GET /v1/notes?query=&tag=&notebook=&status=&limit=`                 | `search_notes` (no query: latest notes)                |
  | `GET /v1/notes/:id`                                                  | `read_note`                                            |
  | `POST /v1/notes`                                                     | `create_note`                                          |
  | `PATCH /v1/notes/:id` (`base_revision` required)                     | `update_note`                                          |
  | `POST /v1/notes/:id/append`                                          | `append_to_note`                                       |
  | `PUT /v1/notes/:id/status`                                           | `set_status`                                           |
  | `DELETE /v1/notes/:id` (to the trash)                                | `trash_note`                                           |
  | `GET /v1/notebooks`, `POST /v1/notebooks`, `PATCH /v1/notebooks/:id` | `list_notebooks`, `create_notebook`, `rename_notebook` |
  | `GET /v1/tags`, `POST /v1/tags`                                      | `list_tags`, `create_tag`                              |
  | `GET /v1/templates`                                                  | `list_templates`                                       |
  | `GET /v1/notes/:id/attachments`                                      | `list_attachments`                                     |
  | `GET /v1/attachments/:id` (file as base64 in `data`)                 | `read_attachment`                                      |
  | `POST /v1/notes/:id/attachments` (`filename`, base64 `data`)         | `add_attachment`                                       |

  ```bash
  curl -H "Authorization: Bearer $TOKEN" "http://127.0.0.1:46110/v1/notes?query=idea"
  curl -H "Authorization: Bearer $TOKEN" -X POST http://127.0.0.1:46110/v1/notes \
    -d '{"title":"From a script","tags":["inbox"]}'
  curl -H "Authorization: Bearer $TOKEN" -X POST "http://127.0.0.1:46110/v1/notes/$NOTE/attachments" \
    -d "{\"filename\":\"chart.png\",\"data\":\"$(base64 -i chart.png)\"}"
  ```

  Attachments (issue #198) travel as base64 inside the JSON body, both ways,
  like the MCP tools: files are small (1 MB, 10 MB on the Pro plan) and the native relay
  stays a UTF-8 pipe. The type is read from the bytes (PNG, JPEG, WebP,
  GIF; else 415); the image is stored like a pasted one (resized, metadata
  stripped, queued for upload), so the answer gives the stored name and
  type. Sending a file the note already holds gives that attachment back
  (200, `created: false`) instead of a copy (201). Errors: 413
  `attachment_too_large` / `attachment_quota_exceeded`, with the limit
  passed in `details.max_bytes` (per file, or for the whole account), 415
  `unsupported_attachment_type`, 503 `attachment_unavailable` for a file
  this device never downloaded while the server is out of reach, 503
  `app_unavailable` when the app cannot answer (signed out, storage error).

- The user's own `styles.css` and `init.js` (issue #209), read from the
  app's **config directory** (`~/Library/Application Support/<identifier>/`
  on macOS, `%APPDATA%\<identifier>\` on Windows, `~/.config/<identifier>/`
  on Linux), when Settings › Custom files turns them on (off by default, on
  this device: `init.js` runs with all the app can do, the settings say so).
  The section shows the folder, opens it (`user_files_open_dir`, main window
  only, created if missing) and tells what became of each file at startup.
  `styles.css` is a `<link>` added after the app's styles, asked for before
  the mount; `init.js` is imported as an ES module once the app runs, in
  every window; what it throws is shown in the settings and the console,
  the app goes on. They are read at startup only: a change applies after a
  reload. The webview's CSP lets no file in, so `src-tauri/src/user_files.rs`
  serves them through a scheme of the app's own, `userfiles` (listed in
  `script-src` and `style-src`; `userfiles://localhost/init.js` on macOS and
  Linux, `http://userfiles.localhost/init.js` on Windows), exactly these two
  names, never cached. If `init.js` keeps the app from working, rename or
  delete the file and restart.

- Local plugins (issue #210, `src-tauri/src/plugins.rs`): each one a folder
  `plugins/<id>/` of the same config directory, with a `manifest.json`:

  ```json
  {
    "id": "word-count",
    "name": "Word count",
    "version": "1.0.0",
    "description": "Optional",
    "author": "Optional",
    "main": "main.js",
    "styles": "styles.css",
    "minAppVersion": "0.1.0"
  }
  ```

  `id` (lower-case letters, digits, dashes) is the folder's name; `main`
  defaults to `main.js`; `main` and `styles` stay inside the folder. Settings
  › Plugins lists every folder with its state (off, on, running, failed,
  too slow to start, running without its styles, changed, incompatible,
  invalid with the reason); a changed one's old approval can be forgotten. None runs before the user
  turns it on, after a confirmation: that approves the **fingerprint** of
  its files (SHA-256 over every path and its bytes, dot files aside), kept
  natively in `plugins.json` next to the folder (a broken `plugins.json` is
  set aside as `plugins.json.bak`, never overwritten). A plugin whose files
  changed since stays off until approved again; an approval of files that
  changed after the list was read is refused. Listing and approving hash the
  files off the main thread; a folder over 1000 files or 50 MB (sizes added
  up before anything is read) or holding anything but plain files and
  folders is invalid. At startup every window lists
  the plugins (`plugins_list`) and runs those approved and unchanged, one
  after the other by id: their `styles` linked, their `main` imported, its
  default export called with the plugin API (`activate(api)`, may be async).
  What one
  throws is shown in the settings and the console; the others, then the
  user's `init.js`, and the app go on; one whose start takes over 10 s is
  left to finish on its own, the next ones do not wait. The `userfiles` scheme serves
  `plugins/<id>/<path>` only for the plugins the last list found approved
  and unchanged (no dot file, no path out of the folder, no symbolic link),
  and each file only while its bytes hash to what that list found: a file
  changed or added since, even one a plugin imports late, is not served
  (`nosniff`, the type comes from the extension). Turning
  a plugin on or off applies after a reload. Approving, turning off and
  opening the folder are granted to the main window only. Not a security
  boundary: a plugin runs with all the app can do, which the confirmation
  says.

- Plugin API (issue #211, `web/src/plugins/api.ts`, the store
  `web/src/stores/plugin_registry.ts`; the authors' guide is
  `docs/plugins.md`, their types and two examples in `examples/plugins/`,
  issue #212): what `activate(api)` may add, also
  given to `init.js` when it has a default export (as plugin `init.js`):
  - `api.commands.register({ id, label, bindings?, run, enabled? })`: a
    command of the palette and the shortcuts (the note window's too), id
    `plugin.<plugin>.<id>`, its bindings customisable like the app's; a
    default key the app (or a plugin listed before) already uses is dropped,
    a bare Enter or Tab refused; an `enabled` that throws is reported once,
    then the command stays off;
  - `api.palette.registerSource({ id, name, items(), choose(itemId) })`:
    items read each time the palette opens, shown with the source's name;
  - `api.editor.registerExtension(extension)` and `api.editor.view()`: a
    CodeMirror extension built with `api.codemirror` (the app's own modules,
    loaded with the first plugin that runs so they stay out of the first
    bundle; one built with another copy is refused at once), applied to the
    editor already open too;
  - `api.markdown.registerRule((md) => …)`: runs on markdown-it after the
    app's rules, for the preview, the presentation and the HTML export (never
    the public page of a shared note); its output is sanitized like a note's
    raw HTML, and a render where a rule throws is done again without them;
    the outline, the palette's headings and the cut into slides keep the
    app's own syntax;
  - `api.ui.addHeaderButton({ id, label, icon?, run(note) })`,
    `addNoteAction({ id, label, run(note) })`, `addSidebarSection({ id,
    title, items(), choose(itemId) })`, `notify(text)`: drawn by the app
    (icon from a fixed list, plain text, a notice 200 characters at most),
    `note` a frozen copy with the text being edited (saved first for a note
    action); entries listed twice under one id are shown once;
  - `api.locale()` for the plugin's own texts.
  Ids are lower-case letters, digits and dashes; an invalid registration
  throws in `activate` (the plugin shows as failed). What a callback throws
  or rejects with is logged with the plugin's id and announced in a notice
  (shown once the current code is done, never while a list computes); the
  app goes on.

- No service worker in this build: updating means installing a new `.dmg`
  (#116).

## Prerequisites (macOS)

- Node 24 and pnpm (as for the rest of the repository), `pnpm install`
- Xcode Command Line Tools: `xcode-select --install`
- Rust: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`

## Commands (from the repository root)

```bash
pnpm dev                 # server on :3333 (in another terminal)
pnpm desktop:dev         # the app in a window, hot reload, talks to localhost:3333

pnpm desktop:build       # installers of this system, for https://<brand.appDomain>
VITE_SERVER_URL=http://localhost:3333 pnpm desktop:build   # for another server

pnpm --filter desktop test    # configuration tests (node --test)
(cd desktop/src-tauri && cargo test)   # Rust unit tests (tray, global shortcuts, server requests, cookie jar, local server)
(cd desktop/src-tauri && cargo test keychain -- --ignored)   # writes to this system's real keychain, then cleans up
pnpm --filter desktop icons   # regenerate src-tauri/icons from the logo kit tile
```

Without a desktop session (a Linux container), the keychain test runs against
a GNOME Keyring of its own:

```bash
dbus-run-session -- sh -c 'printf test | gnome-keyring-daemon --unlock --components=secrets >/dev/null && cargo test keychain -- --ignored'
```

The installers are written to `desktop/src-tauri/target/release/bundle/`, each
system building its own (`bundleTargets` in `scripts/tauri_config.mjs`): `.dmg`
on macOS, NSIS `-setup.exe` on Windows (per user, English and French, unsigned),
`.AppImage` and `.deb` on Linux. On Linux the build needs
`libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf xdg-utils`
(the second one for the tray icon: the bundler stops without it); the app then needs a
glibc at least as recent as the build machine's, so releases are built on the
oldest supported Ubuntu (22.04).

The disk image targets the processor of the Mac it is built on. For an Intel
one from Apple silicon: `rustup target add x86_64-apple-darwin`, then
`pnpm desktop:build --target x86_64-apple-darwin` (written under
`target/x86_64-apple-darwin/release/bundle/`). A release publishes both.

A release (`pnpm release`, `.github/workflows/release.yml`, guide in
`docs/release.md`) runs the same build on a runner of each system, with the
version of its tag (`APP_VERSION`), and publishes the installers.

## First launch of an unsigned build

There is no Apple Developer account yet (#115): the app only has an ad hoc
signature and is not notarized. The release signs and notarizes it once the
Apple secrets are set (`docs/release.md`, `resolveAppleSigning` in
`scripts/tauri_config.mjs`). A `.dmg` built on your own Mac opens normally.
One that was **downloaded** is blocked by Gatekeeper on its first launch:

1. Open the app once and dismiss the warning.
2. System Settings › Privacy & Security › "Open Anyway", then confirm.

If macOS says the app is damaged:
`xattr -dr com.apple.quarantine "/Applications/<App name>.app"`.

## Icons

`src-tauri/icons/` is generated by `tauri icon` from `web/public/favicon.svg`,
the application tile of the logo kit, used as is (vector, so every size is
sharp). Regenerate with `pnpm --filter desktop icons` (`scripts/icons.mjs`),
which also drops the Android, iOS and Windows Store outputs this app does not
use. `icon.icns` (macOS) is the one exception: the tile is full-bleed, so the
script places it unchanged on Apple's icon grid (824 px tile centred on a
transparent 1024 px canvas, `scripts/icon_grid.mjs`); otherwise it looks
bigger than every other Dock icon.

`src-tauri/icons/tray.png` is the tray icon: the kit's symbol alone
(`png/calepin-notes-symbole.png`, copied as is, no tile behind it), placed at
run time on a transparent square so no system stretches it. `tauri icon` does
not touch it. It stays in colour: the kit has no monochrome version, so it is
not a macOS "template" image (the brand forbids recolouring the logo).

## Not checked in CI

The Rust project (and its `cargo test`), the window (and its full screen), the tray icon, the
global shortcuts, the keychain, the URL scheme registration, the local HTTP server, the user files' scheme and the installers
are not built by the pull
request CI. What is tested: the transport, its CSRF handling, the message
format and streaming of `api_fetch` and the real-time stream read through it
(Vitest), the session
and CSRF contract of the server for this client (Japa,
`server/tests/functional/desktop/`), and the generated configuration
(`node --test`).
