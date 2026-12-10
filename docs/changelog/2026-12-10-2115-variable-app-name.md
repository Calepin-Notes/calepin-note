# 2026-12-10

## Variable d'environnement `APP_NAME`

- `server/start/env.ts` : déclaration de `APP_NAME` (chaîne optionnelle), déjà lue par `server/config/logger.ts` sans être validée.
- `server/.env.example` : ajout de `APP_NAME=calepin-notes`.
