# 2026-12-08 — Phase 4 : moteur de synchronisation du client

Moteur de synchronisation de la SPA (SPEC §6, `docs/sync-protocol.md` « Client »). L'interface continue de lire et d'écrire uniquement dans Dexie ; le moteur pousse la file et tire les changements en arrière-plan.

## Base locale (Dexie, version 2)

- `outbox` : une entrée référence l'entité (`{ seq, entity, id, mutation_id, payload? }`), indexée par `[entity+id]`. La mutation est construite et figée (`payload`) au moment de l'envoi, puis renvoyée telle quelle après une coupure.
- Mise à niveau depuis la version 1 : les anciennes entrées (mutation complète, jamais envoyée) ne gardent que leur référence ; l'ordre est conservé.
- Nouvelle table `bases` (clé `[entity+id]`) : dernière version serveur connue de chaque entité, base des fusions à trois voies.
- `conflicts` : `{ id, entity, entity_id (note originale), copy_id (copie de conflit), created_at }`, index sur `copy_id`.
- Les données envoyées excluent `id`, `user_id`, `revision` et `sync_seq`.

## Moteur (`web/src/sync/`)

- Cycle : poussée par lots de 100 (entrées regroupées par entité, créations ordonnées pour que les références existent d'abord), puis tirage jusqu'à `has_more = false`, chaque page et le curseur `last_seq` dans une seule transaction.
- Un seul cycle à la fois, tous onglets confondus (Web Locks `calepin-notes-sync-<id>`, mode `ifAvailable`, repli en mémoire).
- Déclencheurs : démarrage, retour en ligne, retour au premier plan, 2 s après la dernière écriture locale, toutes les 30 s ; délai exponentiel (2 s → 5 min) sur erreur réseau ou serveur ; un 401 arrête la synchronisation sans vider la file.
- Résultats : `accepted` (révision et base mises à jour), `rejected` (journalisé sans contenu ; un tag en double est fusionné dans le tag existant), `conflict` (suppression contre modification, fusion de note, copie « Titre (conflit du JJ/MM/AAAA) » avec ses tags, dernière écriture gagnante pour les autres entités).
- Un tirage n'écrase jamais une entité qui a encore une entrée dans la file.
- Carnet par défaut : créé après le premier tirage complet (ou tout de suite hors ligne / en cas d'échec) ; les doublons sont résolus après chaque tirage (le plus petit identifiant garde la marque).

## Magasin `sync`

- `state` (`synced`, `pending`, `offline`, `error`), `pendingCount`, `conflictCount`, `conflicts`, `conflictByCopyId`, `errorReason`, `lastSyncedAt`, `syncing`, `syncNow()`, `markConflictResolved(id)`.
- Démarré avec la session (page d'accueil), arrêté à la déconnexion.

## Fichiers

- Créés : `web/src/api/sync.ts`, `web/src/sync/{engine,triggers,lock,local_store,push_results}.ts`, `web/src/stores/sync.ts`, `web/src/helpers/{sync_batch,sync_conflicts,sync_pull,sync_results,sync_tags,sync_status,sync_errors,sync_timing,default_notebook}.ts`, `web/src/test/{fake_sync_server,sync_client}.ts`, avec leurs tests.
- Modifiés : `web/src/db/{database,writes,session}.ts`, `web/src/helpers/outbox.ts`, `web/src/pages/app/HomePage.vue`, `web/src/locales/{fr,en}/notes.json` (`notes.conflict.copyTitle`).
