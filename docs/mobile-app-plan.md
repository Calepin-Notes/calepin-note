# Plan: native phone app (phase 18, SPEC §8.10 ter, issue #97)

Personal use first: iOS at least, Android after it. No App Store, no TestFlight, no paid Apple account. Slices 1 and 2 are coded, and wait for their trial on a Mac and two iPhones: [`ios-app.md`](ios-app.md). The rest is not started.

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

What the code needed, as read on 2026-12-31. All of it is done for iOS except the last line:

| Where | Today | Change |
| --- | --- | --- |
| `web/src/api/server_url.ts` | `isDesktop()` means "bundled app", "desktop features" and "desktop window" at once | Separate "native shell" (transport, provider calls, secrets) from "desktop" (tray, windows, local server, plugins) |
| `web/src/composables/useScreen.ts`, `web/src/stores/layout.ts` | The bundled app uses desktop window widths | The phone app uses the web's phone and tablet widths |
| `desktop/src-tauri/src/lib.rs` | Tray, note windows, local server, user files and plugins are compiled everywhere | Restrict them to `#[cfg(desktop)]` |
| `desktop/src-tauri/src/keychain.rs` | A store for macOS, Windows and Linux | iOS: `apple-native-keyring-store` (`protected` feature, to confirm). Android: `android-native-keyring-store` (to evaluate) |
| `desktop/scripts/tauri_config.mjs` | Desktop bundles and capabilities only | Mobile bundles, a mobile capability, an identifier of its own in `brand.ts` |
| `web/vite.config.ts` | Dev server on localhost | Listen on `TAURI_DEV_HOST` for a physical iPhone. Not done: an iPhone gets the built app (`pnpm mobile:ios run`), hot reload is for the simulator |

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
2. **Storage and secrets**: keychain (done in slice 1) and a durable copy of the outbox in a file of the app (`docs/sync-protocol.md`, in French). Done without waiting for slice 1: a web view's storage is "best effort" unless the system grants persistence, and the system may erase it when space runs out ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)). Each image not sent yet has a file of its own (#518, done).
3. **Share** into a note.
4. **Widget**: recent notes and "New note".
5. **Local notifications**: once their purpose is decided.
6. **Android**: the same slices, as an APK installed by hand.

## Who tests what

- **Cloud session (Linux)**: Vitest, Playwright at phone size, Rust tests of the shared code. iOS cannot be built there: the Rust code is only type-checked for it.
- **The owner's Mac**: `pnpm mobile:ios` in the simulator, then on the iPhones, following a written checklist per slice.
- **macOS CI**: none for now, its minutes are billed.

## Notifications

Local notifications are scheduled by the app while it is open. They can announce what the device already knows, never what happens on the server while the app is closed.

| Notification | Needs | Suggested order |
| --- | --- | --- |
| Changes not sent yet, some hours after leaving the app | Nothing new: the outbox | 1 |
| The app must be reinstalled tomorrow (7-day signature) | The expiry date of the provisioning profile, read natively | 1 |
| Reminder on a note, at a date and time | A synced reminder on the note, so a change of data model, sync, web and MCP | 2 |
| Recurring reminder (daily note, weekly review) | A setting on the device | 3 |

Out of reach without push: a note changed by an AI agent, a sync conflict made on another device, a sign-in from a new device. A reminder set on another device is only scheduled on the phone once the app has been opened there.

Every notification is off until the user turns it on, and shows no note text on the lock screen unless they choose so.

## Decisions

- 2026-12-31: reinstalling every 7 days is acceptable for now.
- 2026-12-31: the test devices are an iPhone 15 and an iPhone 16e, so iOS 17 is the minimum.
- 2027-01-01: the owner asked to start slice 2 before reporting the trial of slice 1.
- 2026-12-31: proposed to the owner, who left the choice open: unsent changes, expiring app and reminder on a note first; the recurring reminder later. To confirm before slice 5.

## Open questions

1. The results of slice 1, from the checklist of [`ios-app.md`](ios-app.md#checklist).
