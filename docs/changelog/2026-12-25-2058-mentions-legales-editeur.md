# 2026-12-25 : éditeur dans les mentions légales

- `web/src/legal/fr/notice.md` et `web/src/legal/en/notice.md` : l'éditeur est un particulier, avec son nom et un e-mail de contact. Les lignes « Adresse » et « Immatriculation » disparaissent (éditeur non professionnel, article 1-1, II de la LCEN).
- Reste à compléter : le fournisseur de stockage des sauvegardes hors site et son pays. L'encadré « Contenu provisoire » reste en place d'ici là, et `pnpm release` continue de refuser la publication.
- Test : la partie « Éditeur » ne contient plus de texte à compléter et donne le même contact dans les deux langues.
