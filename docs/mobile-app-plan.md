# Plan: native phone app (phase 17, SPEC §8.10 ter, issue #97)

Personal use first: iOS at least, Android after it. No App Store, no TestFlight, no paid Apple account. Nothing here is implemented yet.

## What a free Apple account allows

Apple's [membership comparison](https://developer.apple.com/support/compare-memberships/) gives these limits for a personal team:

- the app stops opening 7 days after signing, and must be installed again from Xcode;
- 3 apps per device, 3 devices;
- 10 App IDs, which expire after 7 days. An extension has its own App ID, so the app, the share extension and the widget use three.

The simulator needs no account. Tauri's own [signing guide](https://v2.tauri.app/distribute/sign/ios/) only describes the paid program: signing with a personal team is therefore the first thing to check on a real iPhone.

Consequences:

- **No push notifications**: only local ones, scheduled on the device.
- **App Groups** (the folder an app shares with its extensions) are required by the share extension and the widget. Whether a personal team gets them is **not confirmed**: slice 1 checks it, before anything is built on it.
- Installing over the existing app should keep its data, deleting the app loses it: slice 1 checks the first point.

## Approach

Tauri 2, with the Rust crate of `desktop/`. Tauri's defaults are iOS 15 and Android 7 (API 24). Capacitor is the fallback if slice 1 fails.

What the code needs, as read on 2026-12-31:

| Where | Today | Change |
| --- | --- | --- |
| `web/src/api/server_url.ts` | `isDesktop()` means "bundled app", "desktop features" and "desktop window" at once | Separate "native shell" (transport, provider calls, secrets) from "desktop" (tray, windows, local server, plugins) |
| `web/src/composables/useScreen.ts`, `web/src/stores/layout.ts` | The bundled app uses desktop window widths | The phone app uses the web's phone and tablet widths |
| `desktop/src-tauri/src/lib.rs` | Tray, note windows, local server, user files and plugins are compiled everywhere | Restrict them to `#[cfg(desktop)]` |
| `desktop/src-tauri/src/keychain.rs` | A store for macOS, Windows and Linux | iOS: `apple-native-keyring-store` (`protected` feature, to confirm). Android: `android-native-keyring-store` (to evaluate) |
| `desktop/scripts/tauri_config.mjs` | Desktop bundles and capabilities only | Mobile bundles, a mobile capability, an identifier of its own in `brand.ts` |
| `web/vite.config.ts` | Dev server on localhost | Listen on `TAURI_DEV_HOST` for a physical iPhone |

`single-instance`, `updater` and `window-state` do not exist on phones. `deep-link`, `notification`, `dialog` and `opener` do.

The extensions cannot read Dexie, which lives in the app's web view. So:

- **share**: the extension writes to an inbox in the shared folder; the SPA imports it at the next opening through the usual outbox, with an identifier chosen by the extension so that a retry creates no duplicate;
- **widget**: the app writes a small snapshot (id and title of recent notes) after each change; it is erased at sign-out.

## Slices

One issue, one branch and one pull request each; approval between slices.

1. **iOS prototype**. The SPA in the simulator, then on the iPhone: sign in, sync, edit in airplane mode, relaunch, sync again. Go / no-go list:
   - signing with a personal team, and App Groups with it;
   - data kept after an app kill, a restart and a reinstallation over the app;
   - what WebKit promises about IndexedDB in an app's web view;
   - keyboard, edit bar, safe areas, large note.
2. **Storage and secrets**: keychain, durable copy of the outbox if slice 1 shows the need. Sync tests written first.
3. **Share** into a note.
4. **Widget**: recent notes and "New note".
5. **Local notifications**: once their purpose is decided.
6. **Android**: the same slices, as an APK installed by hand.

## Who tests what

- **Cloud session (Linux)**: Vitest, Playwright at phone size, Rust tests of the shared code. iOS cannot be compiled there.
- **The owner's Mac**: `tauri ios dev` in the simulator, then on the iPhone, following a written checklist per slice.
- **macOS CI**: none for now, its minutes are billed.

## Open questions

1. What should a notification announce? The app has no reminders or due dates today, so this would be a new feature: a reminder set on a note, a sync that has been failing for a while, or something else.
2. Is reinstalling every 7 days acceptable? If not, the paid account is the way out, even without the App Store.
3. iPhone model and iOS version, to set the minimum version.
