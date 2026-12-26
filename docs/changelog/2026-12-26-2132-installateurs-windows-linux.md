# 2026-12-26

## Bureau : installateurs Windows et Linux, en bêta (#118)

- Chaque release publie aussi un installateur Windows (`-setup.exe`, NSIS, pour l'utilisateur courant et sans droits d'administrateur, en anglais ou en français selon le système) et deux paquets Linux x86-64 (`.AppImage` et `.deb`, construits sur Ubuntu 22.04). Rien n'est signé : SmartScreen avertit au premier lancement sur Windows. Le `.dmg` macOS ne change pas.
- `release.yml` : le job `desktop` construit sur trois runners ; le job `release` attend les trois et publie chaque fichier sous son nom et sous un nom fixe. `brand.desktopDownloadName` devient `brand.desktopDownloads` (`macos`, `windows`, `appImage`, `deb`).
- `pnpm desktop:build` construit les installateurs du système où il tourne (`bundleTargets()`). Sur Windows et Linux, le programme s'appelle `calepin-notes` au lieu de `desktop`.
- Site de présentation : carte « Windows et Linux (bêta) » dans la section de téléchargement, avec les trois liens et l'aide au premier lancement ; réponse de la FAQ mise à jour.
- Procédures `docs/desktop-release.md` et `docs/release.md` (fr et en) complétées.
