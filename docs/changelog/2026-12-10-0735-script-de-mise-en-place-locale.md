# 2026-12-10 : script de mise en place locale

Une seule commande prépare le projet en local : `pnpm dev:setup`.

## Comportement

- Vérifie les prérequis avant de commencer : Node (version lue dans `engines` de `package.json`), Docker installé et démarré. En cas de manque, le script s'arrête avec un message qui dit quoi faire.
- Enchaîne ensuite : `pnpm install`, démarrage de PostgreSQL et Mailpit (attente du healthcheck), création de `server/.env` depuis `server/.env.example`, génération de `APP_KEY`, compilation de `@calepin/shared`, migrations.
- Relançable sans risque : un `server/.env` existant et une `APP_KEY` déjà renseignée ne sont jamais modifiés.
- `APP_KEY` est générée avec `node ace generate:key --show` puis écrite par le script : la commande sans `--show` réécrit aussi `server/.env.example` (saut de ligne final supprimé), ce qui laissait un fichier modifié dans git.
- `pnpm dev:setup --seed` lance en plus `db:seed` (comptes `alice@example.test` et `bob@example.test`). Le seeder échoue si les comptes existent déjà : à utiliser une seule fois sur une base vide.
- Le script ne démarre pas l'application : il se termine en rappelant `pnpm dev` et les adresses locales.

## Fichiers

- `scripts/setup.mjs` : le script, en Node sans dépendance (fonctionne avant `pnpm install`, et sous Windows).
- `scripts/setup.test.mjs` : tests des fonctions pures (version de Node, lecture et écriture de `APP_KEY`), exécutés par `node --test` au début de `pnpm test`.
- `package.json` : scripts `dev:setup` et `test`.
- `README.md`, `CLAUDE.md` : procédure mise à jour.

## Non couvert par les tests automatiques

L'enchaînement lui-même (Docker, installation, migrations) n'a pas de test automatique ; il a été vérifié à la main sur un clone vierge, en relance, et avec Docker arrêté.
