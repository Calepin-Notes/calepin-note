# Publishing the macOS desktop app

This procedure builds the desktop app's `.dmg`, puts it online and gives testers what they need to install it. Version française : [`desktop-release.fr.md`](desktop-release.fr.md).

The app is **neither signed nor notarized**: there is no Apple Developer account yet (#115). The release is ready to do both once the [Apple secrets](release.md#apple-signature-macos) are set. Until then it installs anyway, but macOS blocks it on its first launch: [part 2](#2-installing-the-app-send-this-to-testers) explains how to open it.

## 1. Publishing a version (maintainer)

### Before you start

- The production server answers over HTTPS (see [`deploy.md`](deploy.md)). The app is built **for one server**: `https://<domain of the brand file>` by default, otherwise the one given in `VITE_SERVER_URL`.
- For a local build, on a Mac: Node 24, pnpm, the Xcode Command Line Tools (`xcode-select --install`) and Rust (rustup). Details in [`desktop/README.md`](../desktop/README.md).

### Step 1: test the build on a Mac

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

### Step 2: publish

The desktop app ships with the rest, from a version tag: `pnpm release minor` (or `patch`, `major`, a number). The **Release** workflow builds the `.dmg` with that number, for the server in the `APP_URL` variable. It updates the server, then publishes the `vX.Y.Z` release with the `.dmg`. Set-up and details: [`release.md`](release.md).

The number in `desktop/package.json` only serves local builds now: a release takes its number from its tag.

### Step 3: share the link

- Public repository: give the release's link, or `https://github.com/<account>/<repository>/releases/latest`, which follows the latest published version.
- Private repository: only the repository's members can download. Download the `.dmg` and host it elsewhere (your site, shared storage).

Send testers the link and part 2 below.

### Current limits

- **One `.dmg` per processor**: `_aarch64.dmg` for Apple silicon (M1 and later), `_x64.dmg` for Intel Macs. A local build targets the Mac's own processor; for the other one, `rustup target add x86_64-apple-darwin` then `pnpm desktop:build --target x86_64-apple-darwin` (file in `target/x86_64-apple-darwin/release/bundle/dmg/`).
- **Automatic updates**: only for versions published with the [signing key](release.md#signing-key-of-the-updates). A version installed before that, and a local build, are updated by hand. So is the `.deb`, whose app shows a notice with the download link when a newer version is out.
- **Keychain**: each build has a different signature, so macOS may ask for the keychain password again after an update.

## 2. Installing the app (send this to testers)

> You need a Mac on macOS 12 or later and an account on the server.

### Install

1. Download the `.dmg` file of your Mac and open it: `_aarch64` for Apple silicon (M1 or later), `_x64` for an Intel processor (Apple menu › About This Mac).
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

The app updates itself: it downloads the new version while you work and installs it when you quit. You find it up to date at the next launch, without "Open Anyway" again. The app must be in Applications, not opened from the `.dmg` disk.

To do it by hand: download the new `.dmg`, quit the app (menu bar icon › Quit, or Cmd+Q), then drag the new version to Applications and choose **Replace**. Your notes are not lost: they are on the server and in the app's data. You may have to do "Open Anyway" and allow the keychain again.

### Close or quit

Closing the window does not quit the app: it stays in the menu bar, ready to use. To quit, use the menu bar icon › Quit, or Cmd+Q.

## 3. Windows and Linux (beta, send this to testers)

The files are on the release page, next to the `.dmg`. These versions have not been tried out the way the macOS one has.

### Windows

You need 64-bit Windows 10 or 11. Open the `-setup.exe` file: the app installs for your account, without administrator rights. The installer is not signed: if SmartScreen says "Windows protected your PC", click **More info**, then **Run anyway**. If WebView2 is missing (it comes with Windows 11), the installer downloads it. The app then updates itself when you quit it; you can also run the new installer.

### Linux

You need a 64-bit (x86-64) system, Ubuntu 22.04, Debian 12 or later.

- **`.deb`**: `sudo apt install ./<file>.deb`. To update, do it again with the new file, then quit the app and open it again; the app tells you when a newer version is out.
- **`.AppImage`**: `chmod +x <file>.AppImage`, then open it. Nothing is installed; the file is replaced by the new version when you quit the app. If it does not open and mentions FUSE, install `libfuse2` (`libfuse2t64` since Ubuntu 24.04).
