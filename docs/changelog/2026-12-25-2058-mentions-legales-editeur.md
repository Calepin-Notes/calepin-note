# 2026-12-25 : éditeur dans les mentions légales

- `web/src/legal/fr/notice.md` et `web/src/legal/en/notice.md` : l'éditeur est un particulier, avec son nom et un e-mail de contact. Les lignes « Adresse » et « Immatriculation » disparaissent (éditeur non professionnel, article 1-1, II de la LCEN).
- La copie hors site des sauvegardes n'est plus annoncée dans les mentions légales ni dans la politique de confidentialité, faute de fournisseur choisi (#278). L'encadré « Contenu provisoire » est retiré et `pnpm release` ne bloque plus sur cette page.
- `docs/deploy.md` et `docs/deploy.en.md` : ajouter le fournisseur aux pages légales quand la copie hors site est activée.
- Tests : aucune page légale ne contient plus de texte à compléter, et les mentions légales donnent le même contact dans les deux langues.
