# 2026-12-09

## Fuseau horaire du compte (issues #37 et #30)

- Nouvelle colonne `users.time_zone` (nom IANA, `UTC` par défaut), exposée dans `AuthUser.timeZone`.
- `PATCH /api/account` accepte `{ timeZone }` (validé contre les fuseaux connus). La SPA y enregistre le fuseau du navigateur à la connexion quand il diffère.
- `renderTemplate` accepte `timeZone` : `{{date}}`, `{{time}}`, `{{datetime}}` et les motifs (`YYYY-MM-DD`, `dddd`, `MMMM`…) sont écrits dans ce fuseau. Le serveur MCP passe celui du compte ; la SPA garde le fuseau de l'appareil.
- Nouveaux helpers partagés : `isTimeZone`, `zonedParts`, `defaultTimeZone`.

Fichiers : `shared/src/helpers/date_format.ts`, `shared/src/helpers/note_template.ts` (+ tests), `server/app/services/account_service.ts`, `server/app/controllers/account_controller.ts`, `server/app/validators/account.ts`, `server/start/routes/account.ts`, `web/src/helpers/time_zone.ts`, `web/src/stores/auth.ts`, migration `add_time_zone_to_users_table`.
