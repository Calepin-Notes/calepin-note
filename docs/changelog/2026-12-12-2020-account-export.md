# 2026-12-12

## Export complet du compte depuis le serveur (#166)

SPEC §8.8 et §9 (`GET /api/export`, portabilité RGPD), phase 13.

### Route

- `GET /api/export` (nom `export.show`) : authentifiée par la session (cookie, guard `web`), sans en-tête d'utilisateur attendu (lecture seule du compte connecté). Répond une archive ZIP **en flux** (`Content-Type: application/zip`, `Content-Disposition: attachment; filename="<slug de la marque>-account-AAAA-MM-JJ.zip"`, `Cache-Control: private, no-store`).
- Limite par compte : nouveau limiteur nommé `account_export`, `apiRateLimits.accountExportsPerHour` = 5 exports par heure (`server/start/limiter.ts`). Au-delà : 429. Valeur fixe pour l'instant ; elle pourra passer par `PlanService` quand les offres feront varier les limites.

### Contenu de l'archive

- `notes/` : l'arborescence Markdown de l'« Exporter tout » hors ligne, à l'identique (dossiers par carnet, carnets vides compris, fichiers `.md` avec en-tête YAML), sous un dossier dédié pour qu'un carnet nommé « attachments » ne se mélange pas au reste.
- `attachments/<id>/<nom de fichier>` : les fichiers des images jointes. Le dossier par id relie les liens `attachment:<id>` des notes à leur fichier. Un fichier perdu sur le disque est sauté (journalisé) et marqué `path: null` dans `account.json`.
- `account.json` (format `calepin-account-export`, version 1) : profil, carnets, notes (métadonnées et chemin dans l'archive, le corps est dans le fichier), tags et liens note-tag, modèles, pièces jointes, historique des révisions, liens publics (révoqués compris), jetons MCP (nom, droit, dates de création et de dernière utilisation) et activité des agents.
- **Aucun secret** : ni hachage du mot de passe, ni secret TOTP, ni codes de récupération, ni hachage ou secret de jeton, ni donnée de session. Le profil passe par un transformer dédié qui choisit ses champs un à un.
- Notes à la corbeille ou supprimées : laissées de côté, comme dans l'export hors ligne, ainsi que ce qui en dépend (liens de tags, pièces jointes, historique, liens publics). L'activité des agents reste entière.
- Tout est lu via la portée propriétaire (`OwnedRepository`, jetons par `AccessTokenService`). La base est lue avant le premier octet ; seuls les fichiers joints sont lus pendant l'envoi, un par un, au rythme du client.

### Partagé

- `shared/src/helpers/export_archive.ts` : `exportFileMarkdown` (le fichier `.md` d'une note, désormais utilisé par le client et le serveur), `fullArchiveName` (déplacé depuis `web/`), `accountArchiveName`, chemins de l'archive du compte.
- `shared/src/helpers/zip_timestamp.ts` : déplacé depuis `web/src/helpers/`, sert aux deux exports.
- `shared/src/account_export.ts` : format de `account.json`.

### Interface

- Réglages > Stockage et hors ligne : bouton « Télécharger l'export complet (serveur) » sous « Exporter tout » (`ServerExportButton.vue`, composable `useServerExport`, client `web/src/api/export.ts`). Message dédié en cas de limite atteinte (429), message réseau hors ligne. Textes en français et en anglais.

### Dépendances

- `archiver` 8 (et `@types/archiver`) dans `server/` pour écrire le ZIP en flux ; `fflate` en dépendance de développement de `server/` pour relire les archives dans les tests.

### Fichiers créés

- Serveur : `app/controllers/account_export_controller.ts`, `app/services/account_export_service.ts`, `app/services/account_archive_service.ts`, `app/transformers/account_export_transformer.ts`, `app/transformers/account_profile_transformer.ts`, `app/helpers/account_archive.ts`, `app/types/account_export.ts`, `start/routes/export.ts`, tests (`tests/functional/export/`, `tests/integration/export/`, `tests/unit/helpers/account_archive.spec.ts`, `tests/unit/transformers/account_*`, `tests/utils/account_export.ts`).
- Web : `src/api/export.ts`, `src/composables/useServerExport.ts`, `src/helpers/server_export.ts`, `src/components/export/ServerExportButton.vue` et leurs tests ; test Playwright dans `e2e/export.spec.ts`.
