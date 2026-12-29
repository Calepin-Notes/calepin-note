# 2026-12-29 : l'app s'ouvre sans attendre le serveur (#325)

La page restait blanche tant que `GET /api/auth/me` n'avait pas répondu, alors que les notes sont déjà sur l'appareil.

- **Structure tout de suite** : `StartupScreen.vue` et `StartupColumns.vue` (dans `web/src/components/app/`) dessinent le logo et les colonnes, à leur largeur, pendant que les premiers fichiers se chargent et que Dexie s'ouvre. Sur une autre page, ou sans compte sur l'appareil : le logo et « Chargement… ».
- **Notes locales sans le réseau** : `auth.load()` ouvre l'app avec le profil gardé sur l'appareil (de la connexion à la déconnexion) et interroge le serveur derrière. `auth.whenSessionChecked()` attend cette réponse.
- **Selon la réponse** :
  - même compte : le profil est mis à jour, et l'étape du thème s'ouvre si elle est due ;
  - session expirée : le brouillon est enregistré, la base locale est fermée et la page de connexion s'affiche, avec retour à la page demandée ;
  - autre compte : la base du premier est fermée avant d'ouvrir celle du second ;
  - serveur injoignable : l'app continue hors ligne, comme avant.
- **Inchangé** : après une déconnexion, même faite hors ligne, le profil n'est plus sur l'appareil et aucune note ne s'affiche.
- Tant que le serveur n'a pas confirmé la session, aucune préférence de compte ne lui est envoyée ; l'assistant de premier lancement et « Quoi de neuf » attendent aussi.
- **À savoir** : une session fermée à distance (mot de passe changé ailleurs) laisse voir les notes locales jusqu'à la réponse du serveur, comme c'était déjà le cas hors ligne.
- Tests : `startup.spec.ts` (serveur lent, session expirée, déconnexion, autre compte) et `startup_offline.spec.ts` (service worker actif, serveur qui ne répond jamais).
