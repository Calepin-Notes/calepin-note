# 2026-12-08 — Phase 4 : intégration des correctifs de la phase 2

Fusion de la branche de la phase 3 (qui a reçu les correctifs de relecture de la phase 2) dans la branche de la phase 4.

## Comportements combinés

- Page d'accueil : l'ouverture de la base locale démarre la synchronisation puis attend le premier tirage avant de créer le carnet par défaut ; un échec d'ouverture affiche l'erreur avec « Réessayer » (`LibraryLoadError`), et la nouvelle tentative arrête la synchronisation avant de refermer la base.
- Déconnexion : le brouillon est enregistré, la synchronisation est arrêtée **avant** la fermeture de la base ; l'erreur de déconnexion s'affiche dans la boîte de dialogue.
- Store d'authentification : `forgetSession()` (session expirée, données locales et outbox conservées) coexiste avec le verrou de session entre onglets et la règle « ne jamais fermer la session d'un autre compte ».

## Client API

- Les appels de synchronisation (`POST /api/sync/push`, `GET /api/sync/pull`) et de révisions envoient l'en-tête `X-Expected-User` (utilisateur de la session locale) ; `apiRequest` accepte des en-têtes supplémentaires.
- Une réponse 409 `E_SESSION_USER_MISMATCH` arrête la synchronisation comme une session expirée (problème `auth`, outbox conservée).
- Historique : la liste est faite de résumés (`NoteRevisionSummary`) ; le corps de la révision sélectionnée est chargé par `GET /api/notes/:id/revisions/:revisionId` avant d'afficher le diff ; la restauration lit `{ note }`.
- La révision sélectionnée à l'ouverture est la plus récente dont le titre ou la longueur du corps diffère de la note (`summaryMatchesNote`).

## Tests

- Parcours Playwright des notes adaptés au compte partagé synchronisé (noms de carnets uniques, compte dédié pour la suppression de l'Inbox).
