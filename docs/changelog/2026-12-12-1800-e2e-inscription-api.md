# 2026-12-12 — Tests e2e : comptes créés par l'API

- Le helper `signUp()` de `web/e2e/session.ts` ne remplit plus le formulaire d'inscription : il appelle `POST /api/auth/register` depuis le contexte du navigateur (`page.request`, qui partage ses cookies avec la page), avec le jeton CSRF lu dans le cookie `XSRF-TOKEN` et la langue `en`, puis ouvre `/`.
- Les attentes restent les mêmes : « Signed in as … », carnet « Inbox » visible, premier `POST /api/sync/push` terminé (le carnet par défaut est bien sur le serveur).
- Les comptes restent non vérifiés : l'assistant de premier lancement ne s'ouvre toujours pas pour eux.
- Le formulaire d'inscription garde son parcours réel dans `web/e2e/auth.spec.ts`, qui n'utilise pas `signUp()`.
- Aucun changement de l'application ni du serveur.
