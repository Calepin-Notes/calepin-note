# Publishing the macOS desktop app

This procedure builds the desktop app's `.dmg`, puts it online and gives testers what they need to install it. Version française : [`desktop-release.md`](desktop-release.md).

The app is **neither signed nor notarized**: there is no Apple Developer account yet (#115). It installs anyway, but macOS blocks it on its first launch: [part 2](#2-installing-the-app-send-this-to-testers) explains how to open it.

## 1. Publishing a version (maintainer)

### Before you start

- The production server answers over HTTPS (see [`deploy.en.md`](deploy.en.md)). The app is built **for one server**: `https://<domain of the brand file>` by default, otherwise the one given in `VITE_SERVER_URL`.
- For a local build, on a Mac: Node 24, pnpm, the Xcode Command Line Tools (`xcode-select --install`) and Rust (rustup). Details in [`desktop/README.md`](../desktop/README.md).

### Step 1: pick the version number

Raise `version` in `desktop/package.json` (for example `0.1.0` → `0.2.0`) and merge it through a PR, like any change. **Wait until that PR is merged** before step 3: the workflow reads the number on `main`, and run too early it would replace the previous version's `.dmg`. That number becomes the version macOS shows, the `.dmg`'s name and the release tag (`desktop-v0.2.0`). Publishing again with the same number replaces the file of the existing release.

### Step 2: test the build on a Mac

```bash
pnpm install
pnpm desktop:build                                              # default server
VITE_SERVER_URL=https://notes.example.com pnpm desktop:build    # another server
```

The `.dmg` is written to `desktop/src-tauri/target/release/bundle/dmg/`. Open it, drag the app to Applications, launch it and check at least:

- signing in to an account;
- a note syncing with the web version;
- the icon in the menu bar.

A `.dmg` built on your own Mac opens without the Gatekeeper block: this test does not show what testers will see.

### Step 3: build and publish with GitHub Actions

1. On GitHub: **Actions › Desktop release › Run workflow**, on the `main` branch.
2. `server_url`: leave empty for the production domain, otherwise the server's URL.
3. Tick `draft_release`.
4. Run it. The build can take up to 30 minutes (the workflow's time limit). macOS minutes are billed higher than the others: only run the workflow after step 2.
5. In **Releases**, open the `Desktop <version>` draft. Replace the notes with what changed and the link to the installation procedure (part 2), then **Publish release**.

Without `draft_release`, the `.dmg` is only kept for 14 days as a workflow artifact, which is handy for a trial.

### Step 4: share the link

- Public repository: give the release's link, or `https://github.com/<account>/<repository>/releases/latest` as long as the repository only publishes `desktop-v*` releases (that link follows the latest published release, whatever it is).
- Private repository: only the repository's members can download. Download the `.dmg` and host it elsewhere (your site, shared storage).

Send testers the link and part 2 below.

### Current limits

- **Apple Silicon only** (M1 and later). Intel Macs are not supported (#117).
- **No automatic update** (#116): to update, download the new `.dmg` and replace the app. Notes are kept.
- **Keychain**: each build has a different signature, so macOS may ask for the keychain password again after an update.

## 2. Installing the app (send this to testers)

> You need a Mac with Apple silicon (M1 or later) and an account on the server.

### Install

1. Download the `.dmg` file and open it.
2. Drag the app to the **Applications** folder.
3. Eject the disk (icon in the Finder) and delete the `.dmg` if you like.

### First launch

The app is not signed by Apple yet: macOS blocks it the first time. This is expected, and you only do it once.

1. Open the app from Applications. macOS shows a warning: click **Done** (or **OK**).
2. Open **System Settings › Privacy & Security**.
3. At the bottom of the page, next to the message about the blocked app, click **Open Anyway**, then confirm with your password or Touch ID.
4. The app opens. Later launches work normally.

**If macOS says the app "is damaged"**, open Terminal and run the command below, replacing `Calepin Notes` with the app's name as it appears in the Applications folder:

```bash
xattr -dr com.apple.quarantine "/Applications/Calepin Notes.app"
```

Then launch the app again.

### Keychain password

The app keeps your session in the macOS keychain. After an update, macOS may ask for permission to use it, because each version has a different signature: type your Mac account password and click **Always Allow**.

### Update

Download the new `.dmg`, quit the app (menu bar icon › Quit, or Cmd+Q), then drag the new version to Applications and choose **Replace**. Your notes are not lost: they are on the server and in the app's data. You may have to do "Open Anyway" and allow the keychain again.

### Close or quit

Closing the window does not quit the app: it stays in the menu bar, ready to use. To quit, use the menu bar icon › Quit, or Cmd+Q.
