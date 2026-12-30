# 2026-12-30 00:15 : le logo mesuré une fois le démarrage fini (#448)

Le test e2e du logo sur sa tuile échouait parfois après un rechargement (« The logo is not on screen »).

- **Cause** : les écrans de démarrage montrent aussi le logo. Quand l'un d'eux laisse la place au suivant, son logo part avec lui ; une mesure commencée dessus ne trouve plus rien. Reproduit sur un processeur ralenti : une mesure vide par rechargement (15 sur 15), toujours avant la fin du démarrage, jamais après.
- **L'app n'est pas en cause** : sur ces 15 rechargements, aucune image affichée n'est sans logo.
- **Correctif** : `web/e2e/logo_tile.spec.ts` attend la fin de l'écran de démarrage, puis mesure la tuile et le logo en une seule fois. Les marges et les tailles vérifiées ne changent pas.

Aucun changement dans l'application.
