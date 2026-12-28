# 2026-12-28 : la release construit de nouveau les installeurs Linux

- `release.yml` : le job Linux installe `libayatana-appindicator3-dev`. Sans cette bibliothèque (icône de la barre système), l'application se compilait, puis la création du `.deb` et de l'`.AppImage` s'arrêtait sur « Can't detect any appindicator library » : la release v0.4.0 n'a pas pu être publiée.
- `desktop/README.md` : la bibliothèque est ajoutée à la liste de ce qu'il faut pour construire sous Linux.
- Test ajouté dans `scripts/release.test.mjs`.
