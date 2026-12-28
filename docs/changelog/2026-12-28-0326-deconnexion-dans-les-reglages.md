# 2026-12-28 : la déconnexion passe dans les réglages

- Sur ordinateur, « Se déconnecter » quitte l'en-tête et rejoint Réglages › Compte, avant la suppression du compte (`web/src/components/settings/account/SignOutSection.vue`). La fenêtre de confirmation (garder ou effacer les données de l'appareil) ne change pas.
- Le bouton revient dans l'en-tête quand les notes locales ne s'ouvrent pas : les réglages sont alors inaccessibles.
- Sur téléphone, le menu du compte garde aussi son entrée « Se déconnecter ».

## Fichiers créés

- `web/src/components/settings/account/SignOutSection.vue`
- `web/src/composables/useSignOut.ts` : ouvre, depuis une page, la fenêtre de déconnexion tenue par `HomePage.vue`.
