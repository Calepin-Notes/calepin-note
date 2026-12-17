# 2026-12-17

## Appels de l'assistant IA limités au fournisseur côté natif (phase 14, issue #205)

- Nouvelle commande Tauri `set_assistant_provider(base)` (`desktop/src-tauri/src/provider_api.rs`) : chaque fenêtre déclare l'adresse de base du fournisseur configuré, vérifiée comme les appels (HTTPS, ou HTTP sur cet appareil, sans identifiants, ni requête ni fragment). Une base vide ou refusée efface la précédente.
- `assistant_fetch` refuse désormais toute URL hors de cette base : autre origine (donc un autre port de l'appareil, un autre hôte) ou chemin en dehors (`…/v1` n'admet pas `…/v10`), et tout appel tant qu'aucune base n'est déclarée.
- Une base par fenêtre (une fenêtre de note peut garder des réglages plus anciens), oubliée quand sa page se recharge ou que la fenêtre se ferme.
- Côté SPA, `web/src/helpers/desktop_provider.ts` (`providerDeclarer`, `declareAssistantProvider`) : le store `assistant` déclare la base au chargement et à chaque changement de réglages (vide quand l'assistant est éteint), et chaque appel attend la déclaration de sa propre base. Une même base n'est envoyée qu'une fois ; une base refusée est renvoyée la fois suivante.
- Permission `allow-set-assistant-provider` donnée à la fenêtre principale et aux fenêtres de note (`desktop/scripts/tauri_config.mjs`, `build.rs`).
- Limite assumée : un script injecté dans la webview pourrait aussi déclarer une autre base ; cela relève la barre, sans être une frontière de sécurité.
- Tests : Rust (`provider_api`), Vitest (`desktop_provider.spec.ts`, `stores/assistant.spec.ts`, `api/assistant.spec.ts`), configuration (`tauri_config.test.mjs`). Documentation : `desktop/README.md`, `CLAUDE.md`.
