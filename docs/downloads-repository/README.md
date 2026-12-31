# Calepin Notes: downloads

*[Version française](README.fr.md)*

Installers of the Calepin Notes desktop app. The source code is not here.

**[Download the latest version](https://github.com/Calepin-Notes/calepin-releases/releases/latest)**. You need an account on [app.calepinnotes.com](https://app.calepinnotes.com).

| System | File |
| --- | --- |
| Mac with Apple silicon (M1 or later), macOS 12 or later | `Calepin-Notes-macOS.dmg` |
| Mac with an Intel processor, macOS 12 or later | `Calepin-Notes-macOS-Intel.dmg` |
| Windows 10 or 11, 64-bit (beta) | `Calepin-Notes-Windows-setup.exe` |
| Linux x86-64: Ubuntu 22.04, Debian 12 or later (beta) | `Calepin-Notes-Linux.deb` or `Calepin-Notes-Linux.AppImage` |

## macOS

Open the `.dmg`, drag the app to **Applications**, then open it from there. The app is not signed by Apple yet, so macOS blocks it once:

1. Dismiss the warning with **Done** (or **OK**).
2. Open **System Settings › Privacy & Security**.
3. At the bottom of the page, click **Open Anyway**, then confirm.

If macOS says the app "is damaged", run this in Terminal, then open the app again:

```bash
xattr -dr com.apple.quarantine "/Applications/Calepin Notes.app"
```

## Windows

Open the `-setup.exe` file. The installer is not signed: if SmartScreen says "Windows protected your PC", click **More info**, then **Run anyway**.

## Linux

- **`.deb`**: `sudo apt install ./Calepin-Notes-Linux.deb`
- **`.AppImage`**: `chmod +x Calepin-Notes-Linux.AppImage`, then open it. If it mentions FUSE, install `libfuse2` (`libfuse2t64` since Ubuntu 24.04).

## Updates

The app updates itself when you quit it. The `.deb` tells you when a newer version is out: download it and install it the same way.
