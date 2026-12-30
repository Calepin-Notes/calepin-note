# 2026-12-30 : les prompts et les réglages de l'assistant IA suivent le compte

Issue #134.

## Prompts personnalisés

- Nouvelle entité synchronisée `assistant_prompts` (`name`, `instruction`) : table PostgreSQL, table Dexie (version 12), file d'attente, hors ligne compris. Le tirage la renvoie avec `include_assistant_prompts=1`.
- Les prompts déjà présents sur l'appareil sont ajoutés au compte à la première ouverture. La reprise peut être rejouée sans doublon, et deux prompts identiques venus de deux appareils n'en font plus qu'un.
- Ils font partie de l'export du compte et sont supprimés avec lui.

## Fournisseur et modèles

- Nouvelle colonne `users.assistant_settings` (JSON : `provider`, `models`), modifiée par `PATCH /api/account` (`assistantSettings`), renvoyée par `GET /api/auth/me` et présente dans l'export (`assistant_settings`).
- Un changement s'affiche tout de suite, attend le réseau si besoin et arrive en direct sur les autres appareils (`account_changed`).
- Un compte sans réglages reçoit ceux du premier appareil qui en a.

## Ce qui reste sur l'appareil

- La clé d'API et l'interrupteur général. Le serveur n'accepte que les champs nommés : une clé envoyée par erreur est ignorée. Des tests le vérifient côté serveur, côté web et de bout en bout.

La politique de confidentialité (français et anglais) indique que les prompts, le fournisseur et les modèles sont stockés sur notre serveur.
