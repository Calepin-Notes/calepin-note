# 2026-12-31 : licence « tous droits réservés » (#501)

- Nouveau fichier `LICENSE` : le code est public pour être lu, pas réutilisé ; l'auto-hébergement n'est pas autorisé. Exception : les fichiers de `examples/plugins/` peuvent être copiés pour écrire des plugins, comme le guide des plugins le propose déjà.
- `"license": "UNLICENSED"` dans les six `package.json` ; `server/package.json` annonçait « MIT » jusqu'ici.
- README et guides de déploiement (français et anglais) : l'installation sur un serveur est réservée à l'exploitant du service officiel.
- SPEC §1 : le dépôt est public, et non privé.
- Test `scripts/license.test.mjs` : aucun paquet ne peut annoncer une licence libre sans que le test échoue.
