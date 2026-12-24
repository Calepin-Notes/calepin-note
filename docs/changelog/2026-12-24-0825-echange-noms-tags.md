# 2026-12-24 : échanger les noms de deux tags

## Synchronisation (`web/`, issue #14)

- Renommer un tag avec le nom d'un autre, lui-même renommé ou supprimé ensuite, laissait le renommage dans la liste des échecs. Il est maintenant renvoyé une fois le nom libéré.
- Un échange de noms (« a » ↔ « b », ou un cercle plus long) passe par un nom intermédiaire unique, envoyé au serveur seulement. Un autre appareil peut le voir jusqu'à la fin de l'échange.
- Un nouveau tag qui prend un nom sur le point d'être libéré n'est plus fusionné dans l'ancien.
- Un nom réellement pris par un autre tag reste signalé comme non synchronisé. Protocole et serveur inchangés.

## Fichiers créés

- `web/src/helpers/tag_renames.ts`, `web/src/helpers/tag_renames.spec.ts`
