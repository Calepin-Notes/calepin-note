# 2026-12-13

## Test de la limite de taille d'une poussée de sync sans échec aléatoire (#176)

- `server/tests/functional/sync/limits.spec.ts` : le test « une poussée au-delà de la limite du serveur est refusée en 413 » envoyait environ 25 Mo. L'analyseur de corps refuse dès l'en-tête `Content-Length` et ferme la connexion pendant que le client écrit encore : le test échouait au hasard avec `write EPIPE`, y compris sur `main`.
- Le test déclare désormais la longueur sans envoyer le corps et lit la réponse 413 ; rien n'est enregistré. Nouvel utilitaire `postDeclaringLength` dans `server/tests/utils/http.ts`. Aucun changement de l'application.
