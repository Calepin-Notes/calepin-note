# 2026-12-13

## Lien « Continuer » de la confirmation d'e-mail affiché après la réponse (#177)

- `web/src/pages/auth/VerifyEmailPage.vue` : le lien « Continuer » s'affichait pendant que la confirmation de l'adresse était encore en cours. Le suivre avant la réponse ouvrait l'application avec un profil encore non vérifié : les notes s'affichaient au lieu de l'étape du thème de la première entrée.
- Le lien n'apparaît plus qu'une fois la réponse reçue (adresse confirmée ou échec), et tout de suite pour un lien sans jeton.
- Tests : `web/src/pages/auth/VerifyEmailPage.spec.ts` (nouveau) ; corrige l'échec aléatoire de `web/e2e/accessibility.spec.ts` › « theme step ».
