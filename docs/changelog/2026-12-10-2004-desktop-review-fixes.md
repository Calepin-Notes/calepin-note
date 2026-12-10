# 2026-12-10 — Application de bureau : corrections après revue de code

Suite de la tranche « `.dmg` macOS » (issue #104), corrections issues de la revue de la PR #123.

## Sécurité

- `VITE_SERVER_URL` en `http://` n'est accepté que pour un serveur local (`localhost`, `127.0.0.1`, `[::1]`). Tout autre hôte doit être en `https://` : sinon le mot de passe et la session partiraient en clair. La compilation s'arrête avec un message explicite.
- Workflow `desktop-release.yml` : le job de compilation n'a plus que `contents: read`. Le brouillon de release passe dans un job `release` séparé, seul à avoir `contents: write`, lancé uniquement si `draft_release` est coché.
- Nouvelle règle ESLint dans `web/` : `fetch` nu et `window.location.origin` sont interdits hors de `src/api/transport.ts`, `src/api/server_url.ts` et `src/helpers/external_links.ts`. Ces appels fonctionnent sur le web mais échouent dans l'application de bureau.

## Corrections

- Un cookie `XSRF-TOKEN` mal encodé dans une réponse est ignoré (le jeton précédent est gardé) au lieu de faire passer la requête pour une panne réseau.
- Au lancement, les requêtes d'écriture simultanées partagent un seul `GET /api/auth/me` pour obtenir le jeton CSRF ; un échec n'empêche pas la tentative suivante.
- Relancer le workflow pour une version déjà publiée en brouillon remplace le `.dmg` de la release (`gh release upload --clobber`) au lieu d'échouer.
- Les liens `mailto:` s'ouvrent dans le client de messagerie du système (permission `opener:allow-open-url` étendue à `mailto:*`), et le clic molette sur un lien externe l'ouvre dans le navigateur.
- Le client temps réel prend l'origine du serveur par `serverOrigin()` (même valeur qu'avant sur le web).

## Build web

- Le code Tauri n'est plus émis dans le build web ni mis en cache par le service worker : le mode est comparé sur place dans `transport.ts` et `main.ts`, ce qui permet au build d'éliminer la branche.

## Tests

- `desktop/scripts/tauri_config.test.mjs` : refus du `http` distant, version identique entre `package.json` et `Cargo.toml`, mode / port / serveur de dev identiques entre `web/` et `desktop/`, permissions et remplacement de release du workflow.
- Vitest : cookie mal encodé, amorçage CSRF partagé et relancé après échec, liens `mailto:`, clic molette.
