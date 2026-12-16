# 2026-12-16 — Application de bureau : liens `calepin://` et note glissée vers une autre application

Phase 14 (SPEC §8.10), issue #108.

## Comportement

- Le schéma d'URL de la marque (`brand.urlScheme`, `calepin`) est déclaré au système par `tauri-plugin-deep-link` : `calepin://note/<id>` ouvre la note dans la fenêtre principale, que le lien lance l'application ou qu'elle tourne déjà (fenêtre cachée derrière l'icône de la barre des menus comprise : elle est réaffichée).
- macOS : le schéma est inscrit dans l'Info.plist du `.dmg` (clé `plugins.deep-link.desktop.schemes` de la configuration générée) ; il ne fonctionne qu'avec l'application installée dans `/Applications`, pas avec `desktop:dev`. Windows et Linux : le lien arrive en argument d'un second lancement, que `tauri-plugin-single-instance` (fonctionnalité `deep-link`) transmet à l'instance en cours ; Linux enregistre le schéma au démarrage.
- Contrôle strict côté Rust : seul le schéma de l'application, l'hôte `note` et un unique segment qui est un identifiant de note (lettres, chiffres, tirets, 64 caractères au plus) sont acceptés ; utilisateur, port, requête, segment supplémentaire ou identifiant invalide font ignorer le lien (trace sur stderr, aucune navigation). Un fragment (`#L12`, titre) est accepté et ignoré : la note s'ouvre en haut.
- La webview n'est jamais dirigée vers le lien : l'identifiant attend côté natif, la fenêtre principale reçoit l'événement `deep-link:open-note` puis le prend avec la commande `take_deep_link_note` (fenêtre principale seulement), le revérifie et ouvre la note. Un lien arrivé avant (démarrage, page de connexion) est pris dès que la bibliothèque locale est ouverte ; depuis les réglages, l'application revient à l'écran des notes.
- Une note absente de ce compte (supprimée, autre compte) laisse l'éditeur sur son état vide habituel.
- Glisser une note de la liste (ou les notes cochées) vers un terminal ou une autre application dépose un lien Markdown par note, `[Titre](calepin://note/<id>)`, une ligne chacun, en `text/plain` (un titre vide devient « Sans titre »). Pas de `text/uri-list` : un terminal collerait l'URL seule. Fonctionne aussi dans la version web (simple texte). Dans l'application, le même glisser déplace toujours les notes vers un carnet.
- Correctif : `src-tauri/build.rs` déclare aussi la commande `api_fetch_cancel`, sans laquelle la compilation de l'application échouait (permission `allow-api-fetch-cancel` introuvable).

## Fichiers

- Créés : `desktop/src-tauri/src/deep_link.rs` (contrôle des liens, identifiant en attente, commande `take_deep_link_note`), `web/src/helpers/desktop_deep_link.ts`, `web/src/composables/useDeepLinkNote.ts`, leurs tests, `web/e2e/note_drag.spec.ts`.
- Modifiés : `desktop/src-tauri/Cargo.toml` (ajout de `tauri-plugin-deep-link` 2, fonctionnalité `deep-link` de `tauri-plugin-single-instance`), `desktop/src-tauri/src/lib.rs`, `desktop/src-tauri/build.rs`, `desktop/scripts/tauri_config.mjs` (clé `plugins.deep-link`, permission `allow-take-deep-link-note` de la fenêtre principale), `web/src/helpers/drag.ts`, `web/src/helpers/desktop_tray.ts` (`onNativeEvent`), `web/src/components/notes/NoteList.vue`, `web/src/components/notes/NoteListItem.vue` (prop `dragNotes` à la place de `dragIds`), `web/src/composables/useNotebookDrop.ts`, `web/src/pages/app/HomePage.vue`, `desktop/README.md`, `CLAUDE.md`.
