---
description: Secrets, variables d'environnement, journaux, limitation de débit et données personnelles
paths:
  - "server/**/*.ts"
  - "web/src/**/*"
---

# Sécurité, configuration et données personnelles

## Secrets et configuration

- Ne jamais committer de secret ni de fichier `.env` ; aucun secret en dur dans le code.
- Variables d'environnement déclarées et validées dans `server/start/env.ts`, documentées dans `server/.env.example`, lues via `env.get(...)` ; jamais `process.env` dans `app/`, `config/`, `database/`, `start/`. `NODE_ENV` via `app.inProduction` / `app.inTest`.
- Aucune clé serveur dans le bundle de la SPA (`VITE_*` = public). La clé du fournisseur d'IA de l'utilisateur reste sur son appareil (SPEC §9), jamais envoyée au serveur.

## Journaux

- Pas de `console.log` commité : logger AdonisJS côté serveur.
- Journaux **sans contenu de notes ni donnée personnelle inutile** (SPEC §9) ; utilisateur identifié par son id seulement ; jamais de mot de passe, jeton ou secret.

## Entrées et authentification

- Toute entrée validée par VineJS ; requêtes SQL brutes uniquement avec liaisons de paramètres.
- Mots de passe hachés via `hash.make()` ; jamais générés ni affichés.
- Jetons (réinitialisation, vérification, MCP) stockés hachés, durée de vie bornée, affichés une seule fois.
- Mot de passe oublié : même réponse que le compte existe ou non. Unicité de l'e-mail insensible à la casse.
- Limitation de débit (`@adonisjs/limiter`, `server/start/limiter.ts`) par compte et par adresse IP sur inscription, connexion, sync et MCP (SPEC §9). Derrière un proxy, dériver la clé IP d'une source fiable (configuration `trustProxy`), jamais d'un en-tête falsifiable.
