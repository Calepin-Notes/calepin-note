// Builds the Tauri configuration of the desktop app from the brand file, so
// that renaming the product only touches shared/src/brand.ts (SPEC §12).
// Pure functions: scripts/tauri.mjs writes the result to
// src-tauri/tauri.conf.json, which is generated and not versioned.

/** Server of a development run (`pnpm dev`). */
export const DEV_SERVER_URL = "http://localhost:3333";

/** Port of the web dev server in desktop mode (web/vite.config.ts). */
export const DEV_PORT = 5174;

/** Label of the main window. */
export const MAIN_WINDOW = "main";

/**
 * Labels of the windows a note opens in (`note-<id>`, issue #107), created
 * at run time by src-tauri/src/note_window.rs.
 */
export const NOTE_WINDOWS = "note-*";

/** Hosts that never leave the machine: the only ones allowed over plain http. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** A release version: three numbers, as the `vX.Y.Z` tags carry them (scripts/release.mjs). */
const RELEASE_VERSION = /^\d+\.\d+\.\d+$/;

/**
 * Version the app is built with: `configured` (APP_VERSION, set by the
 * release workflow from its tag, without the `v`) when given, else the
 * version of desktop/package.json for a local build.
 */
export function resolveAppVersion({ configured, packageVersion }) {
  const version = (configured ?? "").trim() || packageVersion;
  if (!RELEASE_VERSION.test(version)) {
    throw new Error(`APP_VERSION must be a version like 1.2.3: ${version}`);
  }
  return version;
}

/**
 * Server the app is built for: `configured` (VITE_SERVER_URL) when given,
 * else the local server in development and the app domain of the brand. Plain
 * http is refused for a remote host: passwords and the session would travel
 * in clear.
 */
export function resolveServerUrl(brand, { configured, dev }) {
  const given = (configured ?? "").trim().replace(/\/+$/, "");
  const url = given || (dev ? DEV_SERVER_URL : `https://${brand.appDomain}`);
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`VITE_SERVER_URL is not a URL: ${url}`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`VITE_SERVER_URL must be an http(s) URL: ${url}`);
  }
  if (parsed.protocol === "http:" && !LOCAL_HOSTS.has(parsed.hostname)) {
    throw new Error(
      `VITE_SERVER_URL must use https, except for a local server: ${url}`,
    );
  }
  if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error(
      `VITE_SERVER_URL must be an origin, without a path: ${url}`,
    );
  }
  return parsed.origin;
}

/**
 * Content Security Policy of the bundled SPA. The server is absent from
 * `connect-src` on purpose: API calls leave through the app's `api_fetch`
 * command (IPC, src-tauri/src/server_api.rs), never from the webview. The one host the webview calls itself is the public
 * one GitHub snippets are read from. Images of a note may come from anywhere,
 * as on the web; Shiki needs WebAssembly.
 */
export const GITHUB_RAW_ORIGIN = "https://raw.githubusercontent.com";

/**
 * Scheme the user's own `init.js` and `styles.css` are served from (issue
 * #209, src-tauri/src/user_files.rs): `userfiles://localhost/…` on macOS and
 * Linux, `http://userfiles.localhost/…` on Windows. Only scripts and styles
 * may come from it; the SPA loads them only when the user turned them on.
 */
export const USER_FILES_SOURCES = ["userfiles:", "http://userfiles.localhost"];

export function contentSecurityPolicy({ dev, userFiles = true }) {
  const connect = ["'self'", "ipc:", "http://ipc.localhost", GITHUB_RAW_ORIGIN];
  // The phone app has no files of the user's to load.
  const files = userFiles ? USER_FILES_SOURCES : [];
  if (dev)
    connect.push(`ws://localhost:${DEV_PORT}`, `http://localhost:${DEV_PORT}`);
  return {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'wasm-unsafe-eval'", ...files],
    "style-src": ["'self'", "'unsafe-inline'", ...files],
    "img-src": ["'self'", "blob:", "data:", "https:", "http:"],
    "media-src": ["'self'", "blob:", "data:"],
    "font-src": ["'self'", "data:"],
    "worker-src": ["'self'", "blob:"],
    "connect-src": connect,
    "object-src": ["'none'"],
  };
}

/**
 * The webview's requests to its server, through the app's `api_fetch`
 * command (and `api_fetch_cancel` to give one up): it takes a path, the native side adds the server's origin
 * (`plugins.server.origin` below) and refuses any other.
 */
const SERVER_REQUESTS = ["allow-api-fetch", "allow-api-fetch-cancel"];

/**
 * The local HTTP server for scripts (issue #109, src-tauri/src/local_api.rs):
 * the main window starts and stops it, answers its requests from the local
 * data and shows its token in the settings. Never a note window.
 */
const LOCAL_SERVER = [
  "allow-local-api-start",
  "allow-local-api-stop",
  "allow-local-api-respond",
  "allow-local-api-token",
  "allow-local-api-new-token",
];

/**
 * The AI assistant's provider keys in the system keychain (issue #111,
 * src-tauri/src/assistant_keys.rs): the main window reads, saves and
 * forgets them (settings, sign-out); a note window only reads them, for
 * its own editor's assistant.
 */
const ASSISTANT_KEYS_READ = "allow-assistant-keys-load";
const ASSISTANT_KEYS = [
  ASSISTANT_KEYS_READ,
  "allow-assistant-keys-save",
  "allow-assistant-keys-clear",
];

/** The phone app's copy of the changes not sent yet (src-tauri/src/outbox_backup.rs). */
const OUTBOX_BACKUP = [
  "allow-outbox-backup-load",
  "allow-outbox-backup-save",
  "allow-outbox-backup-clear",
  "allow-outbox-backup-load-image",
  "allow-outbox-backup-save-image",
  "allow-outbox-backup-prune-images",
];

/**
 * The AI assistant's calls to the user's provider (issue #136,
 * src-tauri/src/provider_api.rs), from any window with an editor: HTTPS,
 * or plain HTTP on this device, without cookies. Given up with
 * `api_fetch_cancel`. The providers stay out of `connect-src`: the webview
 * never calls them itself. Each call is held to the base address the window
 * declared (`set_assistant_provider`, issue #205).
 */
const ASSISTANT_CALLS = [
  "allow-assistant-fetch",
  "allow-set-assistant-provider",
];

/**
 * The user's own `init.js` and `styles.css` (issue #209): every window
 * asks which ones are there before loading them; only the main window opens
 * their folder (from the settings).
 */
const USER_FILES_READ = "allow-user-files-info";
const USER_FILES = [USER_FILES_READ, "allow-user-files-open-dir"];

/**
 * Local plugins (issue #210, src-tauri/src/plugins.rs): every window lists
 * them (and loads those approved); only the main window approves, turns off
 * and opens their folder, from the settings.
 */
const PLUGINS_READ = "allow-plugins-list";
const PLUGINS = [
  PLUGINS_READ,
  "allow-plugins-approve",
  "allow-plugins-revoke",
  "allow-plugins-open-dir",
];

/** Web and mail links open in the system's apps. */
const OPEN_LINKS = {
  identifier: "opener:allow-open-url",
  allow: [{ url: "https://*" }, { url: "http://*" }, { url: "mailto:*" }],
};

/**
 * What the main window may ask the native side: HTTP requests to the server
 * and nothing else, handing web and mail links to the system, telling the
 * tray menu its language, opening a note in its own window and taking the
 * note a `calepin://note/<id>` link opened, running the local HTTP server
 * (the app's own commands, declared in build.rs), keeping the AI assistant
 * keys in the keychain and calling the AI provider, going full screen for
 * the presentation mode, the user's own `init.js`, `styles.css` and
 * local plugins, and asking which newer version a `.deb` was told about
 * (issue #284).
 * `core:default` lets it hear the "new note" event (tray item, quick-note
 * shortcut) and the "note link" one, and ask whether it is full screen. The global shortcuts and the
 * URL scheme are handled by the native side alone: the webview gets no
 * `global-shortcut:*` nor `deep-link:*` permission.
 */
export function mainCapability() {
  return {
    identifier: MAIN_WINDOW,
    description:
      "The main window talks to its server, opens web links in the browser, translates the tray menu, opens note windows and the notes of calepin links, asks whether a newer .deb is out, runs the local HTTP server for scripts, keeps the AI assistant keys in the keychain, calls the AI provider, goes full screen to present a note, and loads the user's init.js, styles.css and approved plugins.",
    windows: [MAIN_WINDOW],
    permissions: [
      "core:default",
      ...SERVER_REQUESTS,
      OPEN_LINKS,
      "allow-set-tray-locale",
      "allow-open-note-window",
      "allow-take-deep-link-note",
      "allow-available-package",
      ...LOCAL_SERVER,
      ...ASSISTANT_KEYS,
      ...ASSISTANT_CALLS,
      "core:window:allow-set-fullscreen",
      ...USER_FILES,
      ...PLUGINS,
    ],
  };
}

/**
 * A note window: the same requests and links as the main window, another
 * note window, and its own title (the note's) and closing (its session
 * ended), and the user's `init.js`, `styles.css` and approved plugins. No
 * tray menu.
 */
export function noteCapability() {
  return {
    identifier: "note-window",
    description:
      "A note window talks to its server, opens web links in the browser, opens note windows, reads the AI assistant keys, calls the AI provider, names and closes itself, and loads the user's init.js, styles.css and approved plugins.",
    windows: [NOTE_WINDOWS],
    permissions: [
      "core:default",
      ...SERVER_REQUESTS,
      OPEN_LINKS,
      "allow-open-note-window",
      ASSISTANT_KEYS_READ,
      ...ASSISTANT_CALLS,
      "core:window:allow-set-title",
      "core:window:allow-close",
      USER_FILES_READ,
      PLUGINS_READ,
    ],
  };
}

/**
 * The files the user drops on a window (issue #468,
 * src-tauri/src/file_drop.rs), on Linux only: WebKitGTK gives the page none.
 * Every window lists and reads what was dropped on it, nothing else; it
 * never names a path. macOS and Windows give the page the files themselves.
 */
export function fileDropCapability() {
  return {
    identifier: "file-drop",
    description:
      "On Linux, a window reads the files the user has just dropped on it.",
    platforms: ["linux"],
    windows: [MAIN_WINDOW, NOTE_WINDOWS],
    permissions: ["allow-take-dropped-files", "allow-read-dropped-file"],
  };
}

/**
 * The URL scheme the system hands to the app (`brand.urlScheme`, issue #108):
 * written to the bundle's Info.plist on macOS, registered at run time on
 * Linux; src-tauri/src/deep_link.rs reads it back to check each link.
 */
export function deepLinkConfig(brand) {
  return { desktop: { schemes: [brand.urlScheme] } };
}

/** Name of the update feed among the files of a release (scripts/desktop_updates.mjs). */
export const UPDATE_FEED = "latest.json";

/**
 * Whether the app updates itself (issue #116, src-tauri/src/updates.rs):
 * `{ publicKey }` when the release workflow gives both halves of the signing
 * key, else null, for a build that never replaces itself. The private one is
 * read by the Tauri CLI alone; one half without the other is a mistake.
 */
export function resolveUpdates({ publicKey, privateKey, dev }) {
  const key = (publicKey ?? "").trim();
  const signed = (privateKey ?? "").trim() !== "";
  if (dev || (!key && !signed)) return null;
  if (!key || !signed) {
    throw new Error(
      "Set both DESKTOP_UPDATE_PUBLIC_KEY and TAURI_SIGNING_PRIVATE_KEY, or neither: see docs/release.md",
    );
  }
  return { publicKey: key };
}

/** What a Developer ID signature and its notarization need (docs/release.md), read by the Tauri CLI. */
export const APPLE_SIGNING_VARIABLES = [
  "APPLE_CERTIFICATE",
  "APPLE_CERTIFICATE_PASSWORD",
  "APPLE_API_ISSUER",
  "APPLE_API_KEY",
  "APPLE_API_KEY_PATH",
];

/**
 * Whether the macOS app is signed with the Developer ID certificate and
 * notarized (issue #115): all the variables above, or none for an ad hoc
 * signature. Some of them is a mistake: Tauri would only warn that it skips
 * the notarization, and macOS would block the published app.
 */
export function resolveAppleSigning(env) {
  const missing = APPLE_SIGNING_VARIABLES.filter(
    (name) => !(env[name] ?? "").trim(),
  );
  if (missing.length === APPLE_SIGNING_VARIABLES.length) return false;
  if (missing.length > 0) {
    throw new Error(
      `Apple signing is only partly set, missing: ${missing.join(", ")}. See docs/release.md`,
    );
  }
  return true;
}

/**
 * `env` without its empty Apple variables: GitHub gives an empty value for a
 * secret that is not set, which Tauri would take for a certificate.
 */
export function withoutEmptyAppleVariables(env) {
  return Object.fromEntries(
    Object.entries(env).filter(
      ([name, value]) =>
        !name.startsWith("APPLE_") || (value ?? "").trim() !== "",
    ),
  );
}

/** Where the app looks for updates: the feed of the latest GitHub release. */
function updaterConfig(brand, { publicKey }) {
  return {
    pubkey: publicKey,
    endpoints: [
      `https://github.com/${brand.downloadsRepository}/releases/latest/download/${UPDATE_FEED}`,
    ],
    // An older package, though validly signed, never passes for a new version.
    requireSignedVersion: true,
    // A progress bar and no question, for an update installed at launch; the
    // one installed when quitting shows nothing (updates.rs).
    windows: { installMode: "passive" },
  };
}

/** Installers built on each system (`process.platform`); none can be built for another one. */
const BUNDLE_TARGETS = {
  // For the processor of the Mac, or the one `--target` names (Intel, issue #117).
  darwin: ["dmg"],
  win32: ["nsis"],
  linux: ["appimage", "deb"],
};

export function bundleTargets(platform) {
  const targets = BUNDLE_TARGETS[platform];
  if (!targets)
    throw new Error(
      `The desktop app has no installer for this system: ${platform}`,
    );
  return targets;
}

/** The whole tauri.conf.json, for a build on `platform`; `updates` comes from `resolveUpdates`, `appleSigned` from `resolveAppleSigning`. */
export function buildTauriConfig(
  brand,
  {
    serverUrl,
    version,
    dev = false,
    platform = process.platform,
    updates = null,
    appleSigned = false,
  },
) {
  return {
    $schema: "../node_modules/@tauri-apps/cli/config.schema.json",
    productName: brand.name,
    identifier: brand.desktopIdentifier,
    version,
    // The program's file, `desktop` in Cargo.toml: on Linux it is a command
    // in /usr/bin, on Windows the name in the task manager. The macOS bundle
    // keeps the one it was first published with.
    ...(platform === "darwin" ? {} : { mainBinaryName: brand.slug }),
    build: {
      frontendDist: "../dist",
      devUrl: `http://localhost:${DEV_PORT}`,
      beforeDevCommand: "pnpm --filter web dev:desktop",
      beforeBuildCommand: "pnpm --filter web build:desktop",
    },
    app: {
      windows: [
        {
          label: MAIN_WINDOW,
          title: brand.name,
          width: 1280,
          height: 800,
          minWidth: 360,
          minHeight: 480,
          // Tauri takes the drops of the window for itself unless told not
          // to: the page would never see the folders dropped on the import
          // (issue #77), and on Windows no drag at all, even inside the app.
          dragDropEnabled: false,
        },
      ],
      security: {
        csp: contentSecurityPolicy({ dev }),
        capabilities: [
          mainCapability(),
          noteCapability(),
          fileDropCapability(),
        ],
      },
    },
    plugins: {
      // Read by src-tauri/src/lib.rs: the only server `api_fetch` reaches.
      server: { origin: serverUrl },
      "deep-link": deepLinkConfig(brand),
      ...(updates ? { updater: updaterConfig(brand, updates) } : {}),
    },
    bundle: {
      active: true,
      // On macOS an update is the `.app` itself, in an archive: the disk image
      // alone would not leave it behind.
      targets: [
        ...(updates && platform === "darwin" ? ["app"] : []),
        ...bundleTargets(platform),
      ],
      // The signature of each package, next to it.
      createUpdaterArtifacts: updates !== null,
      publisher: brand.name,
      homepage: `https://${brand.domain}`,
      category: "Productivity",
      shortDescription: brand.tagline.en,
      icon: [
        "icons/32x32.png",
        "icons/128x128.png",
        "icons/128x128@2x.png",
        "icons/icon.icns",
        "icons/icon.ico",
      ],
      macOS: {
        // Without the Apple certificate: ad hoc signature, which Apple
        // Silicon requires to run an app at all. With it, Tauri takes the
        // identity of APPLE_CERTIFICATE, and refuses another one named here.
        ...(appleSigned ? {} : { signingIdentity: "-" }),
        minimumSystemVersion: brand.desktopMinimumSystemVersion,
      },
      windows: {
        // For the current user, without administrator rights, in the
        // system's language (English first, as everywhere). Not signed.
        nsis: { installMode: "currentUser", languages: ["English", "French"] },
      },
    },
  };
}

/**
 * What the phone app's only window may ask the native side (SPEC §8.10 ter):
 * requests to its server and to the AI provider, the assistant's keys in the
 * keychain, web and mail links. Nothing of the computer: no tray, no other
 * window, no local server, no user files nor plugins.
 */
export function mobileCapability() {
  return {
    identifier: "mobile",
    description:
      "The phone app talks to its server, opens web links in the browser, keeps the AI assistant keys in the keychain, calls the AI provider and keeps a copy of the changes not sent yet.",
    platforms: ["iOS", "android"],
    windows: [MAIN_WINDOW],
    permissions: [
      "core:default",
      ...SERVER_REQUESTS,
      OPEN_LINKS,
      ...ASSISTANT_KEYS,
      ...ASSISTANT_CALLS,
      ...OUTBOX_BACKUP,
    ],
  };
}

/** The whole tauri.conf.json of the phone app (scripts/ios.mjs). */
export function buildMobileTauriConfig(
  brand,
  { serverUrl, version, dev = false },
) {
  return {
    $schema: "../node_modules/@tauri-apps/cli/config.schema.json",
    productName: brand.name,
    identifier: brand.mobileIdentifier,
    version,
    build: {
      frontendDist: "../dist",
      devUrl: `http://localhost:${DEV_PORT}`,
      beforeDevCommand: "pnpm --filter web dev:mobile",
      beforeBuildCommand: "pnpm --filter web build:mobile",
    },
    app: {
      windows: [{ label: MAIN_WINDOW, title: brand.name }],
      security: {
        csp: contentSecurityPolicy({ dev, userFiles: false }),
        capabilities: [mobileCapability()],
      },
    },
    plugins: { server: { origin: serverUrl } },
    bundle: {
      active: true,
      icon: [
        "icons/32x32.png",
        "icons/128x128.png",
        "icons/128x128@2x.png",
        "icons/icon.icns",
        "icons/icon.ico",
      ],
      // Info.ios.plist, next to the configuration, is merged by Tauri.
      iOS: { minimumSystemVersion: brand.iosMinimumSystemVersion },
    },
  };
}
