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

## Variables d'environnement

Voir `server/.env.example`. Notables : `APP_URL` (liens des e-mails), `REGISTRATION_OPEN` (fermer l'inscription publique), `MAIL_MAILER` (`smtp` en local, `resend` en production avec `RESEND_API_KEY`).

## Limites connues

- iOS peut purger le stockage d'une PWA non utilisée pendant plusieurs semaines ; seules des modifications non encore synchronisées seraient alors perdues (voir phase 5).
