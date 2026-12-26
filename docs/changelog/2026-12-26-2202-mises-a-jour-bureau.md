# 2026-12-26

## Bureau : mises à jour automatiques (#116)

- L'application installée cherche une nouvelle version 30 s après son lancement, puis toutes les 6 h, la télécharge en arrière-plan et l'installe **quand on la quitte**, sans rien demander. Si elle a été coupée avant (ordinateur éteint), l'installation se fait au lancement suivant et l'application redémarre.
- Concernés : macOS (les deux processeurs), Windows et l'AppImage. Pas le `.deb`, qui demanderait un mot de passe (#284), ni une application installée dans un dossier que l'utilisateur ne peut pas modifier.
- Paquets signés, numéro de version compris : une ancienne version ne peut pas se faire passer pour une nouvelle.
- Release : `scripts/desktop_updates.mjs` publie `latest.json` et les archives macOS `Calepin-Notes-macOS.app.tar.gz` et `Calepin-Notes-macOS-Intel.app.tar.gz`.
- **À régler une fois** sur GitHub : secrets `TAURI_SIGNING_PRIVATE_KEY` et `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, variable `DESKTOP_UPDATE_PUBLIC_KEY` (voir `docs/release.md`). Sans eux, la release se publie mais les applications ne se mettent pas à jour.
- Politique de confidentialité : l'application de bureau interroge GitHub, qui reçoit l'adresse IP.
- Fichiers créés : `desktop/src-tauri/src/updates.rs`, `scripts/desktop_updates.mjs`.
