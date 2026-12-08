# 2026-12-08 — Phase 4 : correctifs de la revue (client web)

Correctifs du client de synchronisation et de l'interface après relecture. Le détail du protocole est dans `docs/sync-protocol.md`, section « Client ».

## File d'attente et lots

- Ordre d'envoi : les charges figées repartent dans l'ordre de leur premier envoi (nouveau champ `outbox.send_order`), puis les autres dans l'ordre des écritures. Une création en attente dont dépend une entité (carnet parent, carnet d'une note, note et tag d'un lien) passe avant elle. Supprimer puis recréer un lien note-tag, ou renommer un tag puis recréer son ancien nom, ne donne plus de `duplicate`.
- Lots découpés en octets (`maxPushBytes`, toujours au moins une mutation) en plus des 100 mutations.
- Lot refusé (400, 413, 422) : coupé en deux jusqu'à isoler la mutation fautive, marquée en échec ; le reste part. 429 : nouvel essai avec délai exponentiel. Une poussée en échec n'empêche plus le tirage.
- Performance : avec 5 000 entrées en attente, seuls les enregistrements des groupes du lot et leurs dépendances sont chargés ; la transaction d'écriture ne porte que sur `outbox`.
- Cycle trouvé occupé par un autre onglet : replanifié 2 s plus tard.
- `runWrite` enchaîne des promesses Dexie : une écriture suivie d'une autre opération dans la même transaction ne provoque plus `PrematureCommitError`.

## Rejets et échecs

- Doublon de lien note-tag : le lien existant est adopté. Doublon d'un tag en cours de suppression locale : pas de fusion, la mutation est renvoyée plus tard.
- `invalid` avec version serveur (cycle de carnets…) : la version serveur est réécrite localement et devient la base.
- Création refusée et entités qui en dépendent : nouvelle table Dexie `sync_failures` (version 3 du schéma) ; l'indicateur affiche « n éléments n'ont pas pu être synchronisés » avec le type et le nom de chacun (composant `SyncFailures.vue`). Les journaux ne contiennent jamais de contenu de note.
- Limites de champs (`entityFieldLimits`) appliquées dans les stores, `maxlength` sur le titre de note, le nom de carnet et le nom de tag ; titre de copie raccourci pour garder son suffixe (`web/src/helpers/field_limits.ts`).

## Brouillon et carnet par défaut

- Brouillon qui chevauche ou touche une modification distante : gardé comme copie de conflit (avec ses tags) au lieu d'être perdu.
- Carnet par défaut : créé seulement après un premier tirage réussi ou hors ligne ; si un autre onglet synchronise, attente de `initial_pull_done`.

## Session et onglets

- 409 `E_SESSION_USER_MISMATCH` : synchronisation arrêtée, message « Un autre compte s'est connecté dans ce navigateur ». Après un 401 ou un 409, « Synchroniser maintenant » ne relance plus rien avant une nouvelle connexion.
- Un onglet prévenu (événement `storage`) qu'un autre onglet s'est déconnecté ou a changé de compte enregistre son brouillon, arrête la synchronisation et revient à la connexion ; sa file est conservée.

## Historique des révisions

- Restauration seulement après un cycle `synced` sans entrée en attente pour la note ; messages distincts « occupée », « connexion », « introuvable ». La note restaurée est écrite dans Dexie avec sa base. « Annuler la restauration » seulement tant que la note est à la révision restaurée.
- Diff de Myers plafonné (1 000 lignes modifiées, repli documenté), lignes inchangées repliées avec 3 lignes de contexte et un bouton « n lignes inchangées » ; liste du diff atteignable au clavier.
- Révision par défaut choisie en comparant les corps ; erreur affichée si le corps d'une révision ne se charge pas.

## Interface

- Indicateur : groupe nommé « État de la synchronisation », annonce aux lecteurs d'écran seulement des états hors ligne et erreur (après 1 s), compteur de conflits de tout le compte (le clic quitte l'espace de travail), nom accessible qui commence par le texte visible.
- Bandeau de conflit : distingue l'originale à la corbeille de l'originale supprimée.
- Code mort retiré (`conflictCopyIds` dans `stores/navigation.ts`).

## Tests

- Vitest : `engine_order.spec.ts`, `engine_failures.spec.ts`, `useNoteDraft.clash.spec.ts`, `useSyncAnnouncement.spec.ts`, `field_limits.spec.ts`, `SyncFailures.spec.ts`, spec de `HomePage` complétée (issue #5).
- Playwright : session expirée puis « Se reconnecter » (la modification part après reconnexion), deux onglets d'un même navigateur avec changement de compte, tests de conflit et de corbeille indépendants des autres tests, attente sur `data-saved` au lieu d'un délai fixe, nouvel essai de connexion quand la limite de 30 connexions par minute est atteinte.
