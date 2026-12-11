# 2026-12-11 — Application de bureau : extraits GitHub après fusion de `main`

Suite de la tranche « `.dmg` macOS » (issue #104). La branche reprend `main`, qui apporte les extraits GitHub de la phase 10.

## Comportement

- Les extraits GitHub sont lus directement par la fenêtre sur `raw.githubusercontent.com`, sans passer par le serveur. La politique de sécurité de contenu de l'application de bureau bloquait cet hôte : il est ajouté à `connect-src`. C'est le seul hôte que la fenêtre appelle elle-même ; les appels au serveur passent toujours par le plugin HTTP.
- `web/src/api/github.ts` est exempté de la règle ESLint qui interdit `fetch` nu : il lit des fichiers publics, sans session à transporter.

## Tests

- `desktop/scripts/tauri_config.test.mjs` : `connect-src` contient l'hôte, et cet hôte est bien celui que construit `shared/src/helpers/github_permalink.ts`.

## Non vérifié

- L'affichage d'un extrait GitHub dans la fenêtre macOS (WKWebView) reste à essayer sur un Mac.
