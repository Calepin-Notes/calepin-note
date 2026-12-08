---
name: new-job
description: Crée un traitement asynchrone côté serveur (job de queue ou tâche planifiée) conforme aux conventions de Calepin Notes — injection, idempotence, logs, échec, tests, docs. Ex. /new-job purge_agent_activity cron
---

# Nouveau job : $ARGUMENTS

Format attendu : `<job_name> <queue|cron>`. Aucun système de queue n'est imposé par SPEC §3 : si le dépôt n'en a pas encore, **demander avant d'ajouter la dépendance**, puis suivre la doc AdonisJS à jour. Lis les jobs existants dans `server/app/jobs/` avant d'écrire.

## Étapes

1. **Fichier** — `server/app/jobs/<job_name>.ts`, généré par la commande ace prévue par la doc.
2. **Payload typé** — interface (dans `@calepin/shared` si le client ou un service la réutilise) ; vide pour une tâche planifiée.
3. **Classe** —
   - `@inject()` + services dans le constructeur ; jamais `new X()` ;
   - pas d'import statique de modèle Lucid dans un module de job : `await import('#models/…')` dans `execute()`, commenté (voir `dependency-injection-imports`) ;
   - options : queue nommée, `maxRetries: 3` ;
   - `execute()` **idempotent** (un retry ne duplique rien), `logger.info` au début et à la fin, jamais `console.log`, jamais de contenu de note ni de donnée personnelle dans les logs ;
   - `failed(error)` toujours implémentée : log de l'erreur, récupération si possible.
4. **Dispatch** — depuis un **service**, jamais depuis un contrôleur : `await <JobName>.dispatch(payload)` (avec délai si besoin).
5. **Planification** (`cron`) — dans le fichier de scheduler : expression cron, timezone explicite (`Europe/Paris`), identifiant unique en kebab-case.
6. **État visible dans l'UI** — constantes de statut `as const` + contrainte `CHECK` + factory + seeder (`enums-factories-seeders`).
7. **Tests** — `server/tests/unit/jobs/<job_name>.spec.ts` : effet observable en base, idempotence (deux exécutions), cas d'échec ; dépendances externes remplacées via le conteneur.
8. **Changelog** — `docs/changelog/YYYY-MM-DD-HHMM-<slug>.md`.

## Checklist

- [ ] `pnpm typecheck` OK
- [ ] Dispatch depuis un service
- [ ] `failed()` implémentée, `execute()` idempotent
- [ ] Si cron : planification avec id unique et timezone
- [ ] Tests verts, changelog créé
