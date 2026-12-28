# 2026-12-28 : des commandes à copier sur la page des agents du site

- Section « Connecté en une minute » (`/agents/` et `/fr/agents/`) : un seul bloc à onglets (Claude Code, Codex, autres clients MCP) au lieu de trois blocs de hauteurs inégales. Les onglets sont des boutons radio lus par la feuille de styles : ils marchent sans script.
- Les blocs de code du site passent sur un fond sombre, avec les options, les chaînes et la valeur à remplacer (`cpn_…`) en couleur. Les ligatures sont coupées : `--header` montre bien ses deux tirets.
- Bouton « Copier » sur les blocs de connexion et sur l'exemple `curl`, avec la confirmation « Copié » (annoncée aux lecteurs d'écran). Si le navigateur refuse le presse-papiers, le texte est sélectionné. La règle de projet n'a pas de bouton : son identifiant de carnet est un exemple, la vraie règle se copie dans les réglages.
- Premier script du site : `script-src 'self'` est ajouté à sa Content-Security-Policy (`docker/Caddyfile`). `site/scripts/check_dist.mjs` refuse toujours un script en ligne ou externe, et maintenant les attributs `on…`. Sans JavaScript, le bouton n'apparaît pas.

## Fichiers créés

- `site/src/components/ConnectTabs.astro`
- `site/src/components/code_tokens.ts` et son test
- `site/src/scripts/copy_code.ts`
