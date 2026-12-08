---
description: Cloisonnement multi-utilisateur par une portée propriétaire centralisée ; entité étrangère traitée comme inexistante
paths:
  - "server/app/**/*.ts"
  - "server/start/**/*.ts"
  - "server/tests/**/*.ts"
---

# Cloisonnement par utilisateur (portée propriétaire)

Règle de SPEC §2 et §5, qui remplace le cloisonnement par organisation des projets d'origine.

- **Aucune requête** ne lit ni n'écrit une entité synchronisée (ou toute donnée d'un compte) sans filtre sur l'utilisateur connecté. Ce filtre est **centralisé** (portée de requête Lucid ou service commun), jamais réécrit à la main dans chaque contrôleur ou service.
- `user_id` est toujours attribué par le serveur depuis la session ou le jeton MCP, **jamais accepté depuis le client** (validators : pas de champ `user_id`).
- Une entité d'un autre utilisateur est traitée **comme si elle n'existait pas** : 404 / `XNotFoundError`, jamais 403, aucun message qui permette d'en deviner l'existence. Vaut pour l'API, la sync (mutation poussée sur un id étranger rejetée comme inexistante) et le MCP.
- Les droits d'offre passent par `PlanService`, pas par des conditions locales.
- Toute règle d'autorisation est **nommée, réutilisable et testée** à un seul endroit (portée, service commun, middleware) ; jamais une méthode privée de contrôleur ni une condition inline.

## Tests

Chaque route, outil MCP et chemin de sync a un test de cloisonnement : l'utilisateur B ne peut ni lire, ni modifier, ni supprimer, ni deviner l'existence d'une entité de A (SPEC §6, tests obligatoires).
