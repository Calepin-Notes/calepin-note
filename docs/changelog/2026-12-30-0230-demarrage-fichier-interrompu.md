# 2026-12-30 02:30 : l'app ne reste plus bloquée sur « Chargement… » (#455)

Après un rechargement, l'app restait parfois sur son écran de démarrage, sans fin et sans message.

- **Cause** : il arrive que le navigateur interrompe les fichiers d'une page pendant qu'elle se recharge (`net::ERR_ABORTED`), en ligne comme hors ligne. Les fichiers sont pourtant bien dans le cache et un second chargement réussit. L'app ne le demandait jamais. Ce qui pousse le navigateur à les interrompre n'est pas établi.
- **Nouvel essai** : `loadWithRetry` (`web/src/helpers/load_with_retry.ts`) redemande le fichier après 50 ms, 300 ms puis 1 s. Il sert aux pages (`web/src/router/index.ts`), aux onglets des réglages, à l'éditeur, à l'aperçu, à la note partagée, au QR code et à KaTeX, dont un échec n'est plus gardé en mémoire.
- **Message** : si la première page ne vient toujours pas, l'écran de démarrage dit « L'application n'a pas pu se charger » avec un bouton « Recharger » (`StartupScreen.vue`, prop `failed`). Une page qui échoue plus tard laisse affichée celle qui était ouverte.
- **Mesure** : avant, 3 blocages sur 277 rechargements en ligne et 1 sur 305 hors ligne ; après, aucun sur 740, dont 4 où le navigateur a interrompu des fichiers.
