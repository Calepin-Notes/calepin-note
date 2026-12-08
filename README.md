# Calepin Notes

Application de prise de notes Markdown, hors ligne d'abord, sur ordinateur et téléphone, avec un serveur MCP pour les agents IA. Nom de travail, non validé juridiquement.

Spécification : [`SPEC.md`](SPEC.md). Identité visuelle : [`docs/brand-brief.md`](docs/brand-brief.md). Consignes pour les assistants IA : [`docs/ai-guidelines.md`](docs/ai-guidelines.md).

## Prérequis

- Node.js 24 ou plus récent, pnpm 12 (`corepack enable`)
- Docker (PostgreSQL 18 et Mailpit)

Versions retenues en phase 1 : AdonisJS 7.7, Lucid 22, VineJS 4, Japa 5, Vue 3.5, Vue Router 5, Pinia 4, vue-i18n 11, Vite 8, Tailwind CSS 4.3, Vitest 5, Playwright 1.65, TypeScript 6. Phase 2 : Dexie 4.4, uuid 14 (v7), fake-indexeddb 6 (tests).

## Démarrage local

```bash
pnpm install
docker compose -f docker/docker-compose.yml up -d postgres mailpit
cp server/.env.example server/.env && pnpm --filter server exec node ace generate:key
pnpm --filter server exec node ace migration:run
pnpm dev
```

- Application : http://localhost:5173
- API : http://localhost:3333/api
- E-mails de développement (Mailpit) : http://localhost:8025

Tout lancer dans Docker : `docker compose -f docker/docker-compose.yml up --build`.

## Tests

```bash
pnpm lint && pnpm typecheck && pnpm test   # Japa (PostgreSQL), Vitest
pnpm test:e2e                             # Playwright
```

`pnpm test:e2e` lance deux projets Playwright : `chromium` sur le serveur de développement Vite, et `pwa` sur la version de production (`vite build` puis `vite preview` sur le port 4173, `/api` relayé vers AdonisJS) pour les parcours hors ligne (`web/e2e/offline.spec.ts`).

## Hors ligne (PWA)

- **Installation** : depuis Chrome ou Edge, bouton « Installer » de la barre d'adresse ; sur Android, « Ajouter à l'écran d'accueil » ; sur iOS (Safari), « Partager » puis « Sur l'écran d'accueil ». Le service worker n'existe que dans la version de production (`pnpm build`), pas avec `pnpm dev`.
- **Ce qui marche sans réseau** : l'application se lance depuis le cache du service worker (HTML, JS, CSS, polices, grammaires Shiki, Mermaid, KaTeX) ; les notes viennent de la base locale de l'appareil. On peut créer, modifier, classer, prévisualiser et exporter ses notes ; les modifications attendent dans la file locale et partent à la synchronisation au retour du réseau. L'historique des révisions demande une connexion.
- **Mises à jour** : une nouvelle version n'est jamais appliquée en pleine saisie ; un bandeau « Nouvelle version disponible » propose de recharger.
- **Couleurs** : le manifeste n'a pas de champ standard pour le mode sombre ; il porte la paire claire (écran de démarrage, barre de titre à l'installation). La paire sombre est appliquée par la balise `<meta name="theme-color" media="(prefers-color-scheme: dark)">` de `index.html`.
- **Stockage persistant** : demandé au premier lancement ; le résultat, l'espace utilisé et le bouton « Exporter toutes les notes » sont dans **Réglages › Stockage et hors ligne**.
- **Tester** : `pnpm test:e2e` (projet `pwa`) coupe le réseau, recharge l'application, crée et modifie une note, vérifie le rendu du code, des formules et des diagrammes, puis la synchronisation au retour du réseau.

## Variables d'environnement

Voir `server/.env.example`. Notables : `APP_URL` (liens des e-mails), `REGISTRATION_OPEN` (fermer l'inscription publique), `MAIL_MAILER` (`smtp` en local, `resend` en production avec `RESEND_API_KEY`).

## Limites connues

- iOS peut purger le stockage d'une PWA non utilisée pendant plusieurs semaines ; seules des modifications non encore synchronisées seraient alors perdues. L'état du stockage persistant est affiché dans **Réglages › Stockage et hors ligne**, d'où l'on peut aussi exporter toutes ses notes par précaution.
