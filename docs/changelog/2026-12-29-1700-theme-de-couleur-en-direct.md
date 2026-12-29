# 2026-12-29 17:00 : le thème de couleur change en direct partout

Issue #130. Un thème de couleur choisi sur un appareil s'applique tout de suite aux autres appareils ouverts et aux autres onglets, sans recharger la page. Le mode clair, sombre ou système reste propre à chaque appareil.

## Serveur

- `PATCH /api/account` : quand le thème change vraiment, le serveur envoie le signal temps réel `account_changed` sur le canal de l'utilisateur de la session. L'en-tête `X-Sync-Client`, s'il est présent, revient en `origin` : l'onglet qui a fait le choix ignore son propre signal.

## Application

- Au signal, l'app relit le profil et n'en prend que le thème (`refreshTheme()`, `web/src/stores/auth.ts`). Même lecture quand le canal temps réel se rétablit, un signal ayant pu se perdre.
- Une lecture à la fois. Un choix de l'appareil encore à envoyer l'emporte, et un choix fait pendant la lecture n'est jamais défait par une réponse plus vieille.
- Les autres onglets suivent l'événement `storage` de `appearance.palette`, sans rien renvoyer au serveur. `useStoredRef` n'écrit plus une valeur déjà enregistrée, pour ne pas remettre un ancien thème.

## Fichiers créés

- `web/src/stores/auth_live_theme.spec.ts`
- `server/tests/integration/account/account_theme_signal.spec.ts`
- `server/tests/functional/account/account_theme_signal.spec.ts`
