# 2026-12-25 01:04 : mentions légales, éditeur et contact

- `/legal/notice` (français et anglais) nomme l'éditeur, un particulier qui publie à titre non professionnel, sans société : les lignes « Adresse » et « Immatriculation » disparaissent.
- L'adresse de contact est un lien `mailto:`. Elle vit dans `shared/src/brand.ts` (`contactEmail`) et remplit le nouveau repère `{{contact}}` des pages légales.
- `docs/deploy.md` et `docs/deploy.en.md` : la liste de contrôle demande de vérifier l'éditeur et l'adresse de contact, puis de compléter le fournisseur des sauvegardes hors site, seul point encore ouvert.
