import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { brand } from "@calepin/shared/brand";
import {
  APPLE_SIGNING_VARIABLES,
  DEV_PORT,
  DEV_SERVER_URL,
  MAIN_WINDOW,
  NOTE_WINDOWS,
  buildMobileTauriConfig,
  buildTauriConfig,
  GITHUB_RAW_ORIGIN,
  contentSecurityPolicy,
  USER_FILES_SOURCES,
  deepLinkConfig,
  fileDropCapability,
  mainCapability,
  mobileCapability,
  noteCapability,
  resolveAppVersion,
  resolveAppleSigning,
  resolveServerUrl,
  resolveUpdates,
  withoutEmptyAppleVariables,
} from "./tauri_config.mjs";

const desktopDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const rootDir = join(desktopDir, "..");
const SERVER = "https://notes.example.test";
const read = (...path) => readFileSync(join(rootDir, ...path), "utf8");
const config = (options = {}) =>
  buildTauriConfig(brand, { serverUrl: SERVER, version: "1.2.3", ...options });

test("targets the app domain of the brand by default", () => {
  assert.equal(
    resolveServerUrl(brand, { configured: undefined, dev: false }),
    `https://${brand.appDomain}`,
  );
  assert.equal(
    resolveServerUrl(brand, { configured: "  ", dev: false }),
    `https://${brand.appDomain}`,
  );
});

test("targets the local server in development", () => {
  assert.equal(
    resolveServerUrl(brand, { configured: "", dev: true }),
    DEV_SERVER_URL,
  );
});

test("targets the configured server, as an origin", () => {
  assert.equal(
    resolveServerUrl(brand, {
      configured: " https://notes.example.test/ ",
      dev: false,
    }),
    SERVER,
  );
  assert.equal(
    resolveServerUrl(brand, { configured: "http://localhost:3333", dev: true }),
    "http://localhost:3333",
  );
});

test("refuses a server that is not a plain http(s) origin", () => {
  assert.throws(
    () =>
      resolveServerUrl(brand, { configured: "notes.example.test", dev: false }),
    /not a URL/,
  );
  assert.throws(
    () =>
      resolveServerUrl(brand, {
        configured: "ftp://notes.example.test",
        dev: false,
      }),
    /http\(s\)/,
  );
  assert.throws(
    () =>
      resolveServerUrl(brand, {
        configured: "https://notes.example.test/app",
        dev: false,
      }),
    /origin/,
  );
  assert.throws(
    () =>
      resolveServerUrl(brand, {
        configured: "https://notes.example.test/?a=1",
        dev: false,
      }),
    /origin/,
  );
});

test("refuses plain http for a server that is not local", () => {
  assert.throws(
    () =>
      resolveServerUrl(brand, {
        configured: "http://notes.example.test",
        dev: false,
      }),
    /https/,
  );
  assert.throws(
    () =>
      resolveServerUrl(brand, {
        configured: "http://192.168.1.20:3333",
        dev: true,
      }),
    /https/,
  );
  assert.equal(
    resolveServerUrl(brand, {
      configured: "http://127.0.0.1:3333",
      dev: false,
    }),
    "http://127.0.0.1:3333",
  );
  assert.equal(
    resolveServerUrl(brand, { configured: "http://[::1]:3333", dev: false }),
    "http://[::1]:3333",
  );
});

test("names the app, its window and its bundle from the brand file", () => {
  const built = config();

  assert.equal(built.productName, brand.name);
  assert.equal(built.identifier, brand.desktopIdentifier);
  assert.equal(built.version, "1.2.3");
  assert.equal(built.app.windows.length, 1);
  assert.equal(built.app.windows[0].title, brand.name);
});

test("leaves the files dropped on the window to the page", () => {
  assert.equal(config().app.windows[0].dragDropEnabled, false);
});

// The builder keeps this setting to itself: nothing to ask it at run time,
// so the test reads the sources, every window opened from Rust included.
test("leaves the files dropped on the windows opened from Rust to the page", () => {
  const sources = join(desktopDir, "src-tauri", "src");
  const builders = readdirSync(sources).flatMap((file) =>
    [
      ...readFileSync(join(sources, file), "utf8").matchAll(
        /(?:WebviewWindow|Webview)Builder::new\([\s\S]*?;/g,
      ),
    ].map(([statement]) => ({ file, statement })),
  );

  assert.ok(builders.length > 0);
  for (const { file, statement } of builders) {
    assert.match(statement, /\.disable_drag_drop_handler\(\)/, file);
  }
});

test("lets the main window reach its server only, open web links, translate the tray menu, open note windows, take note links, run the local server, keep the assistant keys, call the AI provider, go full screen and load the user files and plugins", () => {
  const capability = mainCapability();

  assert.deepEqual(capability.windows, ["main"]);
  assert.deepEqual(capability.permissions, [
    "core:default",
    "allow-api-fetch",
    "allow-api-fetch-cancel",
    {
      identifier: "opener:allow-open-url",
      allow: [{ url: "https://*" }, { url: "http://*" }, { url: "mailto:*" }],
    },
    "allow-set-tray-locale",
    "allow-open-note-window",
    "allow-take-deep-link-note",
    "allow-available-package",
    "allow-local-api-start",
    "allow-local-api-stop",
    "allow-local-api-respond",
    "allow-local-api-token",
    "allow-local-api-new-token",
    "allow-assistant-keys-load",
    "allow-assistant-keys-save",
    "allow-assistant-keys-clear",
    "allow-assistant-fetch",
    "allow-set-assistant-provider",
    "core:window:allow-set-fullscreen",
    "allow-user-files-info",
    "allow-user-files-open-dir",
    "allow-plugins-list",
    "allow-plugins-approve",
    "allow-plugins-revoke",
    "allow-plugins-open-dir",
  ]);
});

test("lets a note window reach the same server, open note windows, read the assistant keys, call the AI provider, set its title, close itself and load the user files and plugins", () => {
  const capability = noteCapability();

  assert.deepEqual(capability.windows, ["note-*"]);
  assert.deepEqual(capability.permissions, [
    "core:default",
    "allow-api-fetch",
    "allow-api-fetch-cancel",
    {
      identifier: "opener:allow-open-url",
      allow: [{ url: "https://*" }, { url: "http://*" }, { url: "mailto:*" }],
    },
    "allow-open-note-window",
    "allow-assistant-keys-load",
    "allow-assistant-fetch",
    "allow-set-assistant-provider",
    "core:window:allow-set-title",
    "core:window:allow-close",
    "allow-user-files-info",
    "allow-plugins-list",
  ]);
});

test("never gives a note window the tray menu", () => {
  assert.ok(
    !noteCapability().permissions.includes("core:window:allow-set-fullscreen"),
  );
  assert.ok(!noteCapability().permissions.includes("allow-set-tray-locale"));
  assert.ok(
    !noteCapability().permissions.includes("allow-take-deep-link-note"),
  );
  assert.ok(!noteCapability().permissions.includes("allow-available-package"));
  assert.ok(!noteCapability().windows.includes("main"));
});

test("never lets a note window run the local server or read its token", () => {
  const localServer = noteCapability().permissions.filter(
    (permission) =>
      typeof permission === "string" &&
      permission.startsWith("allow-local-api"),
  );

  assert.deepEqual(localServer, []);
});

test("never lets a note window change or forget the assistant keys", () => {
  assert.ok(
    !noteCapability().permissions.includes("allow-assistant-keys-save"),
  );
  assert.ok(
    !noteCapability().permissions.includes("allow-assistant-keys-clear"),
  );
});

test("never lets a note window open the folder of the user files", () => {
  assert.ok(
    !noteCapability().permissions.includes("allow-user-files-open-dir"),
  );
});

test("never lets a note window approve, turn off or open the plugins", () => {
  for (const permission of [
    "allow-plugins-approve",
    "allow-plugins-revoke",
    "allow-plugins-open-dir",
  ]) {
    assert.ok(!noteCapability().permissions.includes(permission), permission);
  }
});

test("declares the capabilities of the main window, of the note windows and of the dropped files", () => {
  assert.deepEqual(config().app.security.capabilities, [
    mainCapability(),
    noteCapability(),
    fileDropCapability(),
  ]);
});

test("lets every window read the files dropped on it, on Linux only", () => {
  const capability = fileDropCapability();

  assert.deepEqual(capability.platforms, ["linux"]);
  assert.deepEqual(capability.windows, ["main", "note-*"]);
  assert.deepEqual(capability.permissions, [
    "allow-take-dropped-files",
    "allow-read-dropped-file",
  ]);
  for (const { permissions } of [mainCapability(), noteCapability()]) {
    assert.ok(
      !permissions.some((permission) =>
        String(permission.identifier ?? permission).includes("dropped"),
      ),
    );
  }
});

test("declares only the main window: note windows are created at run time", () => {
  assert.deepEqual(
    config().app.windows.map((window) => window.label),
    ["main"],
  );
});

test("names the only server the native requests may reach", () => {
  assert.deepEqual(config().plugins.server, { origin: SERVER });
});

test("registers the URL scheme of the brand with the system", () => {
  assert.deepEqual(deepLinkConfig(brand), {
    desktop: { schemes: [brand.urlScheme] },
  });
  assert.deepEqual(config().plugins["deep-link"], deepLinkConfig(brand));
});

test("grants the webview no deep-link plugin: links are checked natively only", () => {
  const identifiers = [
    ...mainCapability().permissions,
    ...noteCapability().permissions,
  ].map((permission) =>
    typeof permission === "string" ? permission : permission.identifier,
  );

  assert.equal(
    identifiers.some((identifier) => identifier.startsWith("deep-link:")),
    false,
  );
});

test("grants the webview no HTTP plugin: the session cookie stays on the native side", () => {
  const identifiers = [
    ...mainCapability().permissions,
    ...noteCapability().permissions,
  ].map((permission) =>
    typeof permission === "string" ? permission : permission.identifier,
  );

  assert.equal(
    identifiers.some((identifier) => identifier.startsWith("http:")),
    false,
  );
});

test("grants the webview no global shortcut: they are registered natively only", () => {
  const identifiers = mainCapability().permissions.map((permission) =>
    typeof permission === "string" ? permission : permission.identifier,
  );

  assert.equal(
    identifiers.some((identifier) => identifier.startsWith("global-shortcut:")),
    false,
  );
});

test("keeps the server out of the webview: requests leave through the IPC only", () => {
  const csp = contentSecurityPolicy({ dev: false });

  assert.deepEqual(csp["default-src"], ["'self'"]);
  assert.deepEqual(csp["connect-src"], [
    "'self'",
    "ipc:",
    "http://ipc.localhost",
    "https://raw.githubusercontent.com",
  ]);
  assert.equal(csp["script-src"].includes("'unsafe-inline'"), false);
  assert.equal(csp["script-src"].includes("'unsafe-eval'"), false);
  assert.deepEqual(config().app.security.csp, csp);
});

test("lets scripts and styles come from the user files scheme, and nothing else", () => {
  const csp = contentSecurityPolicy({ dev: false });

  for (const directive of ["script-src", "style-src"]) {
    for (const source of USER_FILES_SOURCES)
      assert.ok(csp[directive].includes(source), `${directive} ${source}`);
  }
  for (const [directive, sources] of Object.entries(csp)) {
    if (directive === "script-src" || directive === "style-src") continue;
    assert.equal(
      sources.some((source) => source.includes("userfiles")),
      false,
      directive,
    );
  }
});

test("lists in the policy the scheme the native side serves the user files from", () => {
  const scheme = /pub const SCHEME: &str = "([a-z-]+)";/.exec(
    read("desktop", "src-tauri", "src", "user_files.rs"),
  )?.[1];

  assert.deepEqual(USER_FILES_SOURCES, [
    `${scheme}:`,
    `http://${scheme}.localhost`,
  ]);
});

test("opens the policy to the web dev server in development only", () => {
  const dev = contentSecurityPolicy({ dev: true })["connect-src"];

  assert.ok(dev.includes(`ws://localhost:${DEV_PORT}`));
  assert.ok(dev.includes(`http://localhost:${DEV_PORT}`));
  assert.deepEqual(config({ dev: true }).app.security.csp["connect-src"], dev);
});

test("bundles an ad hoc signed disk image for macOS 12 and later", () => {
  const { bundle } = config({ platform: "darwin" });

  assert.deepEqual(bundle.targets, ["dmg"]);
  assert.equal(bundle.macOS.signingIdentity, "-");
  assert.equal(
    bundle.macOS.minimumSystemVersion,
    brand.desktopMinimumSystemVersion,
  );
});

test("leaves the identity to the Apple certificate when there is one", () => {
  const { macOS } = config({ platform: "darwin", appleSigned: true }).bundle;

  assert.equal("signingIdentity" in macOS, false);
  assert.equal(macOS.minimumSystemVersion, brand.desktopMinimumSystemVersion);
});

test("signs with the Apple certificate only when everything it needs is set", () => {
  const complete = Object.fromEntries(
    APPLE_SIGNING_VARIABLES.map((name) => [name, "value"]),
  );
  const empty = Object.fromEntries(
    APPLE_SIGNING_VARIABLES.map((name) => [name, ""]),
  );

  assert.equal(resolveAppleSigning(complete), true);
  assert.equal(resolveAppleSigning({}), false);
  // GitHub gives an empty value for a secret that is not set.
  assert.equal(resolveAppleSigning(empty), false);
  for (const name of APPLE_SIGNING_VARIABLES) {
    assert.throws(
      () => resolveAppleSigning({ ...complete, [name]: " " }),
      new RegExp(`missing: ${name}\\.`),
    );
  }
});

test("hides the empty Apple variables from Tauri, and nothing else", () => {
  const env = {
    APPLE_CERTIFICATE: "",
    APPLE_API_KEY: "id",
    TAURI_SIGNING_PRIVATE_KEY: "",
    PATH: "/bin",
  };

  assert.deepEqual(withoutEmptyAppleVariables(env), {
    APPLE_API_KEY: "id",
    TAURI_SIGNING_PRIVATE_KEY: "",
    PATH: "/bin",
  });
});

test("bundles a per-user installer in English and French for Windows", () => {
  const { bundle } = config({ platform: "win32" });

  assert.deepEqual(bundle.targets, ["nsis"]);
  assert.deepEqual(bundle.windows.nsis, {
    installMode: "currentUser",
    languages: ["English", "French"],
  });
});

test("bundles an AppImage and a Debian package for Linux", () => {
  assert.deepEqual(config({ platform: "linux" }).bundle.targets, [
    "appimage",
    "deb",
  ]);
});

test("refuses a system without an installer", () => {
  assert.throws(
    () => config({ platform: "freebsd" }),
    /no installer for this system: freebsd/,
  );
});

test("names the program after the brand, except in the macOS bundle already published", () => {
  assert.equal(config({ platform: "linux" }).mainBinaryName, brand.slug);
  assert.equal(config({ platform: "win32" }).mainBinaryName, brand.slug);
  assert.equal(config({ platform: "darwin" }).mainBinaryName, undefined);
});

test("bundles icons that exist", () => {
  for (const icon of config().bundle.icon) {
    assert.ok(existsSync(join(desktopDir, "src-tauri", icon)), icon);
  }
});

test("builds and serves the web app in desktop mode", () => {
  const { build } = config();
  const webScripts = JSON.parse(
    readFileSync(join(rootDir, "web", "package.json"), "utf8"),
  ).scripts;

  assert.equal(build.frontendDist, "../dist");
  assert.equal(build.devUrl, `http://localhost:${DEV_PORT}`);
  assert.equal(build.beforeBuildCommand, "pnpm --filter web build:desktop");
  assert.equal(build.beforeDevCommand, "pnpm --filter web dev:desktop");
  assert.match(webScripts["build:desktop"], /--mode desktop/);
  assert.match(webScripts["dev:desktop"], /--mode desktop/);
});

test("keeps the product name out of the Rust project", () => {
  const sources = [
    "Cargo.toml",
    "build.rs",
    "src/main.rs",
    "src/lib.rs",
    "src/labels.rs",
    "src/note_window.rs",
    "src/shortcuts.rs",
  ]
    .map((file) => readFileSync(join(desktopDir, "src-tauri", file), "utf8"))
    .join("\n");

  assert.equal(sources.includes(brand.name), false);
  assert.equal(sources.toLowerCase().includes(brand.slug), false);
  assert.equal(sources.includes(brand.domain), false);
});

test("lets the webview reach the host GitHub snippets are read from", () => {
  const helper = read("shared", "src", "helpers", "github_permalink.ts");

  assert.ok(
    helper.includes(`export const githubRawOrigin = '${GITHUB_RAW_ORIGIN}'`),
  );
  assert.ok(
    contentSecurityPolicy({ dev: false })["connect-src"].includes(
      GITHUB_RAW_ORIGIN,
    ),
  );
});

test("gives the Rust crate the version of the package", () => {
  const { version } = JSON.parse(read("desktop", "package.json"));
  const crate = read("desktop", "src-tauri", "Cargo.toml");

  assert.equal(/^version = "(.+)"$/m.exec(crate)?.[1], version);
});

test("agrees with the web app on the desktop mode, port and development server", () => {
  const viteConfig = read("web", "vite.config.ts");
  const serverUrl = read("web", "src", "api", "server_url.ts");
  const scripts = JSON.parse(read("web", "package.json")).scripts;

  const mode = /export const DESKTOP_MODE = '(.+)'/.exec(serverUrl)?.[1];
  assert.ok(mode);
  assert.equal(
    /export const DESKTOP_MODE = '(.+)'/.exec(viteConfig)?.[1],
    mode,
  );
  assert.match(scripts["dev:desktop"], new RegExp(`--mode ${mode}\\b`));
  assert.match(scripts["build:desktop"], new RegExp(`--mode ${mode}\\b`));
  assert.equal(
    Number(/export const DESKTOP_DEV_PORT = (\d+)/.exec(viteConfig)?.[1]),
    DEV_PORT,
  );
  assert.equal(
    /export const DESKTOP_DEV_SERVER = '(.+)'/.exec(serverUrl)?.[1],
    DEV_SERVER_URL,
  );
});

test("compares the mode in place with the native modes, where the web build must drop code", () => {
  const serverUrl = read("web", "src", "api", "server_url.ts");
  const modes = [
    ...serverUrl.matchAll(/export const (?:DESKTOP|MOBILE)_MODE = '(.+)'/g),
  ].map((match) => match[1]);
  assert.equal(modes.length, 2);

  for (const file of [
    ["api", "transport.ts"],
    ["main.ts"],
    ["helpers", "desktop_window.ts"],
  ]) {
    const literals = [
      ...read("web", "src", ...file).matchAll(
        /import\.meta\.env\.MODE [!=]== '(.+?)'/g,
      ),
    ];
    assert.ok(literals.length > 0, file.join("/"));
    for (const [, literal] of literals)
      assert.ok(modes.includes(literal), literal);
  }
});

test("agrees with the Rust side and the web app on the note windows", () => {
  const rust = read("desktop", "src-tauri", "src", "note_window.rs");
  const helper = read("web", "src", "helpers", "note_window.ts");
  const prefix = /pub const LABEL_PREFIX: &str = "(.+)";/.exec(rust)?.[1];
  const route = /const ROUTE: &str = "(.+)";/.exec(rust)?.[1];

  assert.equal(`${prefix}*`, NOTE_WINDOWS);
  assert.equal(MAIN_WINDOW.startsWith(prefix ?? ""), false);
  assert.equal(
    /export const NOTE_WINDOW_PATH = '\/(.+)'/.exec(helper)?.[1],
    route,
  );
  assert.equal(
    /export const OPEN_NOTE_WINDOW_COMMAND = '(.+)'/.exec(helper)?.[1],
    "open_note_window",
  );
  assert.match(read("desktop", "src-tauri", "build.rs"), /"open_note_window"/);
});

test("agrees with the Rust side and the web app on note links", () => {
  const rust = read("desktop", "src-tauri", "src", "deep_link.rs");
  const helper = read("web", "src", "helpers", "desktop_deep_link.ts");
  const event = /pub const OPEN_NOTE_EVENT: &str = "(.+)";/.exec(rust)?.[1];

  assert.equal(
    /export const DEEP_LINK_NOTE_EVENT = '(.+)'/.exec(helper)?.[1],
    event,
  );
  assert.equal(
    /export const TAKE_DEEP_LINK_NOTE_COMMAND = '(.+)'/.exec(helper)?.[1],
    "take_deep_link_note",
  );
  assert.match(rust, /pub const NOTE_HOST: &str = "note";/);
  assert.match(
    read("web", "src", "helpers", "note_links.ts"),
    /\$\{brand\.urlScheme\}:\/\/note\//,
  );
  assert.match(
    read("desktop", "src-tauri", "build.rs"),
    /"take_deep_link_note"/,
  );
});

test("declares in build.rs and registers every app command a window is granted", () => {
  const declared = [
    ...read("desktop", "src-tauri", "build.rs").matchAll(
      /^\s*"([a-z_]+)",?$/gm,
    ),
  ].map((m) => m[1]);
  const handler =
    /generate_handler!\[([\s\S]*?)\]\)/.exec(
      read("desktop", "src-tauri", "src", "lib.rs"),
    )?.[1] ?? "";
  const registered = handler
    .replaceAll(/#\[[^\]]*\]/g, "")
    .split(",")
    .map((path) => path.trim().split("::").pop())
    .filter(Boolean);
  const granted = new Set(
    [
      mainCapability(),
      noteCapability(),
      fileDropCapability(),
      mobileCapability(),
    ]
      .flatMap(({ permissions }) => permissions)
      .filter(
        (permission) =>
          typeof permission === "string" && !permission.includes(":"),
      )
      .map((permission) =>
        permission.replace(/^allow-/, "").replaceAll("-", "_"),
      ),
  );

  assert.ok(granted.has("api_fetch_cancel"));
  for (const command of granted) {
    assert.ok(
      declared.includes(command),
      `${command} is granted but not declared in build.rs`,
    );
    assert.ok(
      registered.includes(command),
      `${command} is granted but not registered in lib.rs`,
    );
  }
  assert.deepEqual([...declared].sort(), [...registered].sort());
});

test("builds with the version of the release tag when APP_VERSION is set", () => {
  assert.equal(
    resolveAppVersion({ configured: " 1.4.0 ", packageVersion: "0.1.0" }),
    "1.4.0",
  );
});

test("builds with the version of desktop/package.json without APP_VERSION", () => {
  assert.equal(
    resolveAppVersion({ configured: undefined, packageVersion: "0.1.0" }),
    "0.1.0",
  );
  assert.equal(
    resolveAppVersion({ configured: "", packageVersion: "0.1.0" }),
    "0.1.0",
  );
});

test("refuses a version that is not three numbers", () => {
  for (const configured of ["v1.4.0", "1.4", "1.4.0-beta.1", "latest"]) {
    assert.throws(
      () => resolveAppVersion({ configured, packageVersion: "0.1.0" }),
      /APP_VERSION must be a version/,
    );
  }
});

test("updates itself only when built with both halves of the signing key", () => {
  assert.deepEqual(
    resolveUpdates({ publicKey: " pub ", privateKey: "secret", dev: false }),
    { publicKey: "pub" },
  );
  assert.equal(
    resolveUpdates({ publicKey: undefined, privateKey: undefined, dev: false }),
    null,
  );
  // GitHub gives an empty value for a secret that is not set.
  assert.equal(
    resolveUpdates({ publicKey: "", privateKey: "", dev: false }),
    null,
  );
  assert.throws(
    () => resolveUpdates({ publicKey: "pub", privateKey: "", dev: false }),
    /or neither/,
  );
  assert.throws(
    () => resolveUpdates({ publicKey: "", privateKey: "secret", dev: false }),
    /or neither/,
  );
});

test("never updates a development run", () => {
  assert.equal(
    resolveUpdates({ publicKey: "pub", privateKey: "secret", dev: true }),
    null,
  );
});

test("looks for signed updates in the latest release of the downloads repository", () => {
  const { updater } = config({ updates: { publicKey: "pub" } }).plugins;

  assert.equal(updater.pubkey, "pub");
  assert.deepEqual(updater.endpoints, [
    `https://github.com/${brand.downloadsRepository}/releases/latest/download/latest.json`,
  ]);
  assert.equal(updater.requireSignedVersion, true);
});

test("has no update feed by default", () => {
  const built = config();

  assert.equal("updater" in built.plugins, false);
  assert.equal(built.bundle.createUpdaterArtifacts, false);
});

test("signs the packages of an app that updates itself, the macOS app included", () => {
  const updates = { publicKey: "pub" };

  assert.equal(config({ updates }).bundle.createUpdaterArtifacts, true);
  assert.deepEqual(config({ updates, platform: "darwin" }).bundle.targets, [
    "app",
    "dmg",
  ]);
  assert.deepEqual(config({ updates, platform: "win32" }).bundle.targets, [
    "nsis",
  ]);
});

test("gives the webview no say in the updates", () => {
  const permissions = JSON.stringify([mainCapability(), noteCapability()]);

  assert.doesNotMatch(permissions, /updater/);
  assert.match(
    read("desktop", "src-tauri", "src", "updates.rs"),
    /const CONFIG: &str = "updater";/,
  );
});

test("builds the phone app under its own identifier, in mobile mode", () => {
  const built = buildMobileTauriConfig(brand, {
    serverUrl: "https://notes.example.test",
    version: "1.2.3",
  });
  const viteConfig = read("web", "vite.config.ts");
  const scripts = JSON.parse(read("web", "package.json")).scripts;
  const mode = /export const MOBILE_MODE = '(.+)'/.exec(
    read("web", "src", "api", "server_url.ts"),
  )?.[1];

  assert.equal(built.identifier, brand.mobileIdentifier);
  assert.notEqual(built.identifier, brand.desktopIdentifier);
  // Android accepts no hyphen in an identifier.
  assert.match(built.identifier, /^[a-z]+(\.[a-z]+)+$/);
  assert.equal(built.version, "1.2.3");
  assert.equal(built.plugins.server.origin, "https://notes.example.test");
  assert.equal(
    built.bundle.iOS.minimumSystemVersion,
    brand.iosMinimumSystemVersion,
  );
  assert.equal(
    built.build.beforeBuildCommand,
    "pnpm --filter web build:mobile",
  );
  assert.equal(built.build.beforeDevCommand, "pnpm --filter web dev:mobile");
  assert.ok(mode);
  assert.equal(/export const MOBILE_MODE = '(.+)'/.exec(viteConfig)?.[1], mode);
  assert.match(scripts["build:mobile"], new RegExp(`--mode ${mode}\\b`));
  assert.match(scripts["dev:mobile"], new RegExp(`--mode ${mode}\\b`));
});

test("grants the phone app nothing of the computer", () => {
  const { security } = buildMobileTauriConfig(brand, {
    serverUrl: "https://notes.example.test",
    version: "1.2.3",
  }).app;
  const lib = read("desktop", "src-tauri", "src", "lib.rs");
  const handler = /generate_handler!\[([\s\S]*?)\]\)/.exec(lib)?.[1] ?? "";
  const compiledOn = (system) =>
    [...handler.matchAll(/#\[cfg\(([^\]]*)\)\]\s*\w+::(\w+)/g)]
      .filter((match) => system(match[1]))
      .map((match) => match[2]);
  const computerOnly = compiledOn((condition) => condition !== "mobile");

  assert.deepEqual(security.capabilities, [mobileCapability()]);
  assert.ok(computerOnly.includes("open_note_window"));
  for (const permission of mobileCapability().permissions) {
    if (typeof permission !== "string") continue;
    const command = permission.replace(/^allow-/, "").replaceAll("-", "_");
    assert.equal(
      computerOnly.includes(command),
      false,
      `${command} is not compiled on a phone`,
    );
  }
  const phoneOnly = compiledOn((condition) => condition === "mobile");
  assert.deepEqual(phoneOnly, [
    "outbox_backup_load",
    "outbox_backup_save",
    "outbox_backup_clear",
    "outbox_backup_load_image",
    "outbox_backup_save_image",
    "outbox_backup_prune_images",
  ]);
  for (const command of phoneOnly) {
    const permission = `allow-${command.replaceAll("_", "-")}`;
    assert.ok(
      mobileCapability().permissions.includes(permission),
      `${command} is not granted to the phone app`,
    );
    for (const capability of [mainCapability(), noteCapability()]) {
      assert.equal(
        capability.permissions.includes(permission),
        false,
        `${command} is granted to a computer`,
      );
    }
  }
  for (const source of USER_FILES_SOURCES)
    assert.equal(JSON.stringify(security.csp).includes(source), false);
});

test("says why the phone app needs the camera, or iOS ends it when a photo is taken", () => {
  const plist = read("desktop", "src-tauri", "Info.ios.plist");

  assert.match(
    plist,
    /<key>NSCameraUsageDescription<\/key>\s*<string>.+<\/string>/,
  );
});
