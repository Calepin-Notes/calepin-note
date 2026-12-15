# 2026-12-15

## Application de bureau : corrections de la relecture (#104)

- **Jeton CSRF sur les anciens WebKit** : `Headers.getSetCookie()` n'existe qu'à partir de Safari 17, alors que l'application accepte macOS 12. Sans cette méthode, chaque requête échouait comme une coupure réseau. Le nouveau helper `setCookiesOf()` (`web/src/helpers/cookies.ts`) se replie sur l'en-tête `set-cookie` combiné et le découpe sans couper les dates `Expires`.
- **Jeton CSRF périmé** : le serveur répond désormais à un jeton refusé par `403 { code: 'E_BAD_CSRF_TOKEN' }` au lieu de la redirection de Shield, inutilisable par la SPA (`server/app/exceptions/handler.ts`). La réponse porte un nouveau cookie `XSRF-TOKEN` : le transport de bureau (`web/src/api/transport.ts`) renvoie alors la requête une seule fois avec ce jeton, ou en demande un s'il manque. La version web reçoit maintenant le code qu'elle attendait déjà.
- **Tests** : contrat serveur du client de bureau (refus d'un jeton périmé avec un jeton neuf, reconnexion après déconnexion dans la même session de l'application), tests Vitest du repli et du nouvel essai.
- **Workflow de publication** : actions tierces épinglées sur un commit ; une nouvelle exécution attend la précédente au lieu de l'annuler en plein envoi.
