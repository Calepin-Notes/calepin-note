# 2026-12-28 : une seule couleur pour les textes indicatifs des champs

- Les textes indicatifs (« Rechercher des notes », « Ajouter une étiquette »…) prenaient la couleur du texte à 50 %, le défaut de Tailwind : 2,60 à 4,53:1 selon le thème. Ils sont tous en `cocoa-soft`, comme le titre d'une note : 4,98:1 au moins sur cream, white et butter, dans les 12 thèmes (`web/src/styles/main.css`). Aucune palette ne change.

## Tests

- `shared/src/brand.spec.ts` (contraste), `web/src/styles/placeholder.spec.ts` (une seule couleur), `web/e2e/placeholder.spec.ts` (couleur affichée dans les 12 thèmes).
