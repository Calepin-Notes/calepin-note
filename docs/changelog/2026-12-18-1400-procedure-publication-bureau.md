# 2026-12-18

## Procédure de publication de l'application de bureau macOS

- Nouveau guide `docs/desktop-release.md` (version anglaise `docs/desktop-release.en.md`) :
  - côté mainteneur : choisir le numéro de version dans `desktop/package.json`, tester `pnpm desktop:build` sur un Mac, lancer le workflow **Desktop release** avec `draft_release`, publier la release et partager le lien ;
  - côté testeurs : installation du `.dmg`, premier lancement d'une application non signée (« Ouvrir quand même », `xattr -dr com.apple.quarantine`), accès au trousseau, mise à jour manuelle, fermer et quitter.
- Les limites actuelles sont rappelées : pas de signature Apple (#115), Apple Silicon uniquement (#117), pas de mise à jour automatique (#116).
- Liens ajoutés depuis `docs/deploy.md`, `docs/deploy.en.md` et `desktop/README.md`.
