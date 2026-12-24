# 2026-12-24 : une note remise en état garde ses tags

## Synchronisation (`web/`, issue #19)

- Une note supprimée définitivement sur un appareil et modifiée sur un autre revenait sans ses tags. L'appareil qui l'a modifiée lui rend maintenant les tags qu'il avait, après le tirage qui suit le conflit.
- Un tag supprimé entre-temps n'est pas recréé, et un tag retiré de la note sur cet appareil ne revient pas.
- Fonctionne aussi quand la suppression des liens a été tirée avant la poussée de la note (poussée en échec, modification pendant un cycle).
- Protocole et serveur inchangés. Les liens à rendre sont gardés dans `sync_state` (`note_links_to_restore`).

## Fichiers créés

- `web/src/sync/restored_links.ts`, `web/src/sync/engine_restored_links.spec.ts`
