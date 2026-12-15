# 2026-12-15 — Application de bureau : fonctions de la phase 13 après fusion de `main`

Suite de la tranche « `.dmg` macOS » (issue #104). La branche reprend `main`, qui apporte les réglages du compte (#164), l'export complet par le serveur (#166) et deux correctifs (#176, #177).

## Comportement

- **Export complet (serveur)** : `GET /api/export` passait par un `fetch` nu, qui échoue dans l'application de bureau (la fenêtre n'est pas servie par le serveur). Il passe maintenant par `httpFetch` (`web/src/api/transport.ts`) : dans l'application, le ZIP revient en binaire par le plugin HTTP, avec son nom tiré de `Content-Disposition`. Sur le web, rien ne change.
- **Lien public d'une note** : le lien affiché dans la fenêtre de partage est construit sur l'origine du serveur (`serverOrigin()`), et non plus sur celle de la fenêtre (`tauri://localhost` dans l'application).
- **Assistant de premier lancement, étape « agent IA »** : la commande de connexion MCP pointe vers le serveur, comme dans les réglages des jetons.
- `web/src/api/assistant.ts` est exempté de la règle ESLint qui interdit `fetch` nu : il appelle le fournisseur d'IA de l'utilisateur, jamais le serveur.
- Réglages du compte (e-mail, mot de passe, langue), changement de mot de passe qui déconnecte les autres sessions, suppression du compte, pages légales `/legal/:page` et connexion en deux étapes passaient déjà par le client API unique : aucun changement nécessaire.

## Tests

- `web/src/api/export.spec.ts` : en mode bureau, l'archive est demandée au serveur par le client natif, octets et nom de fichier conservés.
- `web/src/composables/useNoteShare.spec.ts`, `web/src/components/onboarding/StepAgent.spec.ts` : en mode bureau, le lien public et la commande MCP portent l'adresse du serveur.

## Limites connues

- L'assistant IA intégré n'est pas disponible dans l'application de bureau : sa politique de sécurité de contenu n'autorise pas l'hôte du fournisseur (prévu avec #111).
- L'enregistrement du ZIP par un lien `<a download>` reste à essayer dans la fenêtre macOS (WKWebView).
