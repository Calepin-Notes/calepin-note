# 2026-12-30 : les prompts et les réglages de l'assistant IA suivent le compte

Issue #134.

## Prompts personnalisés

- Nouvelle entité synchronisée `assistant_prompts` (`name`, `instruction`) : table PostgreSQL, table Dexie (version 12), file d'attente, hors ligne compris. Le tirage la renvoie avec `include_assistant_prompts=1`.
- Les prompts déjà présents sur l'appareil sont ajoutés au compte à la première ouverture. La reprise peut être rejouée sans doublon, et deux prompts identiques venus de deux appareils n'en font plus qu'un.
- Ils font partie de l'export du compte et sont supprimés avec lui.

## Fournisseur, modèles et adresse personnalisée

- Nouvelle colonne `users.assistant_settings` (JSON : `provider`, `models`, `customBaseUrl`), modifiée par `PATCH /api/account` (`assistantSettings`), renvoyée par `GET /api/auth/me` et présente dans l'export (`assistant_settings`).
- Un changement s'affiche tout de suite, attend le réseau si besoin et arrive en direct sur les autres appareils (`account_changed`).
- Seuls les champs changés sont envoyés, puis fusionnés par le serveur : deux appareils qui changent des réglages différents gardent les deux changements.
- Au premier lancement, chaque appareil ajoute au compte ce que celui-ci n'a pas encore, sans remplacer ce qui s'y trouve.
- Les onglets d'un même navigateur partagent ces réglages sans rechargement (`useStoredRef`, option `acrossTabs`).
- **Adresse changée sur un autre appareil** : les clés sont rangées par fournisseur, donc toutes les adresses personnalisées partagent la même. L'appareil affiche la nouvelle adresse avec un bouton « Utiliser cette adresse » ; avant ce clic, il ne lui envoie ni clé ni texte, et l'application de bureau ne la déclare pas à sa partie native. Saisir une adresse vaut confirmation sur l'appareil.
- Une adresse invalide, ou qui contient un identifiant, un mot de passe ou des paramètres, reste sur l'appareil.

## Ce qui reste sur l'appareil

- La clé d'API et l'interrupteur général. Le serveur n'accepte que les champs nommés : une clé envoyée par erreur est ignorée. Des tests le vérifient côté serveur, côté web et de bout en bout.

La politique de confidentialité (français et anglais) indique que les prompts, le fournisseur, les modèles et l'adresse personnalisée sont stockés sur notre serveur.
