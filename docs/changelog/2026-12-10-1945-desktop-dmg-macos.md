# 2026-12-10 : application de bureau macOS, premier `.dmg` (#104)

Première tranche de la phase 14 (SPEC §8.10), avancée pour rendre l'application téléchargeable sur Mac : la même SPA dans une fenêtre Tauri 2, avec l'icône du kit logo et une image disque `.dmg`.

## Ce qui est livré

- Paquet `desktop/` (ajouté au workspace pnpm) : projet Tauri 2 (`src-tauri/`), plugins `http` et `opener`.
- `pnpm desktop:dev` (fenêtre avec rechargement à chaud, serveur local) et `pnpm desktop:build` (`.dmg` dans `desktop/src-tauri/target/release/bundle/dmg/`).
- La SPA est embarquée dans l'application : elle s'ouvre sans réseau, les notes restent dans la base locale (IndexedDB de l'application).
- Workflow GitHub **Desktop release** (`.github/workflows/desktop-release.yml`), lancé à la main uniquement, qui construit le `.dmg` sur un runner macOS et le publie en artefact (et en brouillon de release sur demande).

## Comportements notables

- **Serveur** : l'application est construite pour un serveur. `VITE_SERVER_URL` à la compilation, sinon `http://localhost:3333` en développement et `https://<brand.domain>` pour un build. La fenêtre ne peut joindre que ce serveur.
- **Requêtes** : elles ne partent plus de la page mais du plugin HTTP de Tauri, qui garde le cookie de session. Le jeton CSRF est lu dans les `Set-Cookie` des réponses et renvoyé dans `X-XSRF-TOKEN` ; au premier envoi après un lancement, un `GET /api/auth/me` le récupère. **Aucun changement côté serveur** : ni CORS, ni cookies.
- **Liens externes** : ouverts dans le navigateur du système.
- **Agents IA** : la commande de connexion affichée dans Réglages pointe vers le serveur, pas vers l'adresse interne de l'application.
- **Signature** : ad hoc, sans notarisation (pas de compte Apple Developer). Un `.dmg` téléchargé est bloqué au premier lancement ; il faut l'autoriser dans Réglages Système › Confidentialité et sécurité › « Ouvrir quand même » (voir README).
- **Marque** : nom, identifiant du bundle et domaine viennent de `shared/src/brand.ts` (nouveau champ `desktopIdentifier`). `desktop/src-tauri/tauri.conf.json` est généré et non versionné.
- **Sécurité** : politique de sécurité du contenu (CSP) stricte dans la fenêtre ; la page n'a accès qu'aux requêtes HTTP vers le serveur et à l'ouverture de liens web.

## Limites de cette version (issues ouvertes)

- Pas de temps réel : les changements d'un autre appareil arrivent à la synchronisation périodique (#112).
- Pas de mise à jour automatique ni de bandeau « Nouvelle version » : il faut réinstaller un `.dmg` (#116).
- Apple Silicon seulement (#117) ; Windows et Linux plus tard (#118).
- Cookie de session dans un fichier du cache de l'application (#113).
- Signature Developer ID et notarisation (#115).
- Reste du §8.10 : raccourcis globaux (#105), barre système (#106), fenêtre séparée (#107), liens `calepin://` (#108), serveur HTTP local (#109), mode présentation (#110), clés IA dans le trousseau (#111), `init.js` / `styles.css` / plugins (#114).

## Fichiers créés ou modifiés

- `shared/src/brand.ts` : `desktopIdentifier`.
- `web/src/api/server_url.ts`, `web/src/api/transport.ts` (nouveaux) ; `client.ts`, `attachments.ts`, `realtime.ts` passent par eux.
- `web/src/helpers/external_links.ts` (nouveau), `web/src/helpers/cookies.ts` (`readSetCookie`), `web/src/main.ts`, `TokenCreateDialog.vue`.
- `web/vite.config.ts` : mode `desktop` (sortie dans `desktop/dist`, service worker désactivé, port 5174) ; scripts `dev:desktop` et `build:desktop`.
- `desktop/` : `package.json`, `scripts/tauri_config.mjs`, `scripts/tauri.mjs`, `src-tauri/` (Cargo, sources, icônes), `README.md`.
- `.github/workflows/desktop-release.yml`, `pnpm-workspace.yaml`, `package.json` (scripts `desktop:dev`, `desktop:build`), `.gitignore`.

## Tests

- Vitest : `server_url.spec.ts`, `transport.spec.ts`, `external_links.spec.ts`, `cookies.spec.ts`, `realtime.spec.ts`, `AgentsSection.spec.ts`, `build/vite_config.spec.ts`, `shared/src/brand.spec.ts`.
- Japa : `server/tests/functional/desktop/transport_contract.spec.ts` (session et CSRF avec l'origine de la fenêtre de bureau, CSRF activé, aucun en-tête CORS accordé).
- `node --test` : `desktop/scripts/tauri_config.test.mjs` (configuration générée, périmètre HTTP, signature, déclencheur du workflow).
- Essai réel sous Linux (WebKitGTK, fenêtre virtuelle) : connexion, session conservée après relance, création d'une note envoyée au serveur, rendu du code, des formules et des diagrammes sans violation de la CSP, ouverture hors ligne.
- Non testé ici : compilation macOS, `.dmg`, Gatekeeper, envoi de pièces jointes depuis la fenêtre de bureau.
