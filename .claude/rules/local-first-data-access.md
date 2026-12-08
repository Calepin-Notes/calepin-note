---
description: La SPA lit et écrit uniquement dans Dexie ; le réseau passe par le moteur de sync et un client API unique ; navigation par Vue Router
paths:
  - "web/src/**/*.{vue,ts}"
  - "server/app/controllers/**/*.ts"
---

# Accès aux données côté SPA (local d'abord)

Équivalent, pour une SPA hors ligne, des règles Inertia des projets d'origine (« pas de fetch JSON manuel dans les écrans », « formulaires via le client du framework », « auth via le framework »). SPEC §4 fait foi.

## Données

- **Les pages, composants et stores lisent et écrivent uniquement dans Dexie** ; l'interface n'attend jamais le réseau.
- Chaque écriture locale d'une entité synchronisée ajoute son entrée dans l'`outbox` **dans la même transaction Dexie** ; seule la couche de données (`web/src/db/`, stores Pinia) fait ces écritures, jamais un composant directement.
- **Aucun `fetch` dans un composant, une page ou un store métier.** Tout appel réseau passe par :
  - le **moteur de synchronisation** pour les entités synchronisées (`POST /api/sync/push`, `GET /api/sync/pull`) ;
  - un **client API unique** (`web/src/api/`) pour le reste (auth, compte, jetons, révisions, export).
- Le client API est le **seul** endroit qui gère cookies de session (`credentials`), en-tête CSRF, sérialisation JSON et traduction des erreurs `{ message, code }` ; aucun helper CSRF dupliqué ailleurs.

## Authentification et session

- L'utilisateur courant vient d'un store Pinia alimenté par `GET /api/auth/me` (et mis à jour par login/logout), pas de requêtes de vérification dispersées dans les composants.
- Navigation après connexion ou déconnexion par Vue Router (`router.push`), jamais `window.location`.
- Session expirée hors ligne : l'application reste utilisable et demande la reconnexion au retour du réseau, **sans vider l'outbox** (SPEC §7).

## Navigation

- Navigation interne : `<RouterLink>` ou `router.push`, jamais `<a href="/…">`.
- Exceptions, signalées par un commentaire (et un `eslint-disable` motivé si une règle l'impose) : lien externe, `mailto:` / `tel:`, téléchargement ou export, ouverture dans un nouvel onglet (`<a target="_blank" rel="noopener">`).

## Côté serveur

- Les routes appelées par la SPA répondent en JSON via des transformers, avec des statuts HTTP corrects ; les erreurs métier passent par le handler (voir `thin-controllers-domain-errors`).
