# 2026-12-30 : documentation du dépôt en anglais d'abord

Issue #264.

- **README** : `README.md` est en anglais, la version française est dans `README.fr.md`. Chacune renvoie vers l'autre en tête.
- **Guides en deux langues** : `X.md` est l'anglais (ancien `X.en.md`), `X.fr.md` le français (ancien `X.md`). Concernés dans `docs/` : `agent-context`, `deploy`, `desktop-release`, `plan-with-your-agent`, `plugins`, `release`. Un ancien lien vers `X.en.md` sur `main` ne mène plus à rien ; ceux qui visent un tag marchent toujours.
- **Liens mis à jour** : page Aide de l'application (`web/src/onboarding/guides.ts`), `docker/.env.prod.example`, `docker-compose.prod.yml`, `scripts/deploy.sh`, `desktop/README.md`, `examples/plugins/README.md`, `CLAUDE.md`. Les notes de chaque release renvoient à la section anglaise « Installing the app ».
- **Informations périmées du README corrigées dans les deux langues** : quatre projets Playwright, tous sur des versions de production ; l'application de bureau reçoit les signaux temps réel (#112) ; chemins des réglages depuis leur découpage en onglets (#235) ; une release publie tous les installateurs, pas seulement le `.dmg`.
- Le changelog, la SPEC et les documents qui n'existent qu'en français ne changent pas de langue.

Fichier créé : `scripts/docs_links.test.mjs` (liens et ancres de la documentation, mêmes sections dans les deux langues), lancé par `pnpm test`.
