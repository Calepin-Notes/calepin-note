# 2026-12-30 00:10 : le contraste vérifié une fois les fondus finis (#432)

Le test e2e de la double authentification échouait parfois sur une machine chargée : contraste de 3,83 sur le bouton d'envoi.

- **Cause** : après un code refusé, le libellé du bouton passe en 150 ms de transparent (chargement) à sa couleur. Le code suivant est saisi pendant ce fondu, et axe mesurait une couleur intermédiaire. Reproduit avec un fondu ralenti : contraste de 4,02 au lieu de 4,5.
- **Correctif** : `violations()` (`web/e2e/axe.ts`), la vérification commune à tous les tests e2e, attend la fin des transitions en cours avec `settledColors()` avant de mesurer. Les règles et les seuils ne changent pas.
- **Test créé** : `web/e2e/axe.spec.ts`. Une couleur en plein fondu n'est plus signalée ; un contraste trop bas à la fin du fondu l'est toujours, alors que l'ancienne vérification le manquait.

Aucun changement dans l'application.
