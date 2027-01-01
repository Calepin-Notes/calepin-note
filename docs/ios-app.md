# The iPhone app, on your own iPhone

How to build the iOS prototype (phase 18, slices 1 and 2, issue #97) on a Mac and install it on an iPhone with a free Apple account. Version française : [`ios-app.fr.md`](ios-app.fr.md). What comes next: [`mobile-app-plan.md`](mobile-app-plan.md).

This has not run on a simulator or an iPhone yet. Signing with a free account in particular is a check of this slice, not a known result.

## 1. Prepare the Mac (once)

1. Xcode, from the App Store. Open it once and let it install the iOS platform.
2. [Homebrew](https://brew.sh), Node 24, pnpm and [Rust](https://rustup.rs).
3. The iOS targets of Rust, and CocoaPods:

   ```bash
   rustup target add aarch64-apple-ios x86_64-apple-ios aarch64-apple-ios-sim
   brew install cocoapods
   ```

4. In the repository: `pnpm install`.

The first run may install other tools with Homebrew (`xcodegen`, `libimobiledevice`).

## 2. In the simulator

No Apple account needed.

```bash
pnpm mobile:ios run "iPhone 16e"
```

Without a name, the command asks for the device. The first build takes several minutes. The app talks to the production server: **use a test account**, not your real notes.

To work on the code with your local server, run `pnpm dev`, then in another terminal:

```bash
pnpm mobile:ios dev "iPhone 16e"
```

## 3. On your iPhone

1. Xcode › Settings › Accounts: add your Apple account. A "Personal Team" appears.
2. Plug the iPhone in and accept "Trust This Computer".
3. Run `pnpm mobile:ios open`. Xcode opens the project; **leave the terminal open**, Xcode needs it.
4. In Xcode, select the project, its `_iOS` target, then **Signing & Capabilities**: tick "Automatically manage signing" and choose your Personal Team.
5. Choose your iPhone at the top of the window and press ▶.
6. On the iPhone, turn on Settings › Privacy & Security › **Developer Mode** when asked, and restart it.
7. If the iPhone refuses to open the app: Settings › General › VPN & Device Management, trust your developer account.

Do the same with the second iPhone. Once installed, the app works without the Mac.

Next times, with the iPhone plugged in: `pnpm mobile:ios run`, then choose it in the list. If several teams are found, give the ID of yours: `APPLE_DEVELOPMENT_TEAM=XXXXXXXXXX pnpm mobile:ios run`.

**After 7 days the app no longer opens.** Install it again the same way, over the old one. **Do not delete it first**: its unsent changes would be lost.

## Checklist

Tell what fails, with the iPhone model and iOS version.

| # | Do | Expected |
| --- | --- | --- |
| 1 | Install with the Personal Team | The app opens |
| 2 | Sign in with a test account | The notes arrive |
| 3 | Swipe the app away, open it again | Still signed in |
| 4 | Airplane mode, write a note, swipe the app away, open it again | The note is there |
| 5 | Leave airplane mode | The note reaches the web app |
| 6 | Restart the iPhone, open the app | Signed in, notes there |
| 7 | Write a note in airplane mode, then install the app again over itself | The unsent note is still there |
| 8 | Change the same note on both iPhones in airplane mode, reconnect both | A merge or a conflict copy, nothing lost |
| 9 | Write in a note | The edit bar sits on the keyboard, the text is not hidden |
| 10 | Look at the top and the bottom of each screen | Nothing under the Dynamic Island, the notch or the home bar |
| 11 | Open a very long note, scroll, write | Fluid |
| 12 | Tap a web link in a note | It opens in Safari |
| 13 | Add a photo to a note, from the library then with the camera | It appears, and on the web too |
| 14 | Export a note | **Probably nothing happens**: to confirm |
| 15 | In Xcode, Signing & Capabilities › + Capability › App Groups | Whether the Personal Team is allowed to add it. Remove it afterwards |
| 16 | Write a note with a photo in airplane mode. With the iPhone plugged in, Safari on the Mac › Develop › the iPhone › the app, Console: run the line below, swipe the app away. Leave airplane mode, open it and sign in if asked | The unsent note is back with its photo, then reaches the web app |

Line 16 plays what the system does when it erases the web view's storage:

```js
for (const { name } of await indexedDB.databases()) indexedDB.deleteDatabase(name)
```

Line 15 decides whether sharing from other apps and the widget are possible without the paid program.

## If it does not work

- **Another icon, or a project that looks wrong**: delete `desktop/src-tauri/gen/apple` and start again. The folder is generated; the signing team must be chosen again.
- **"The bundle identifier is not available"**: tell us, it is `mobileIdentifier` in `shared/src/brand.ts`.
- **The simulator is not found**: `xcrun simctl list devices available` gives the names.
- **Another server**: `VITE_SERVER_URL=https://notes.example.com pnpm mobile:ios run`. A plain `http` address only works for `localhost`, so in the simulator.
- **To read the app's errors**: Safari on the Mac, Develop menu, then the iPhone (Settings › Apps › Safari › Advanced › Web Inspector on the iPhone).
