# 2026-12-28 : une suppression ne se confirme plus avec le bouton principal

- `BaseButton` : variante `danger` (fond `danger`, texte cream, 4,8:1 au minimum, en Nord clair).
- `ConfirmDialog` : prop `danger`. Elle est posée sur les six confirmations qui suppriment : note (une ou plusieurs), corbeille, carnet, modèle, jeton d'agent. L'activation d'un plugin et le renouvellement du jeton local gardent le bouton principal : on y accorde ou recrée un accès.
- Suppression définitive d'une seule note : le texte donne son titre (« Sans titre » s'il est vide). Pour plusieurs notes, leur nombre, comme avant.
- Catalogue `/design-system` et `docs/brand-brief.md` à jour.

## Tests

- `BaseButton.spec.ts`, `ConfirmDialog.spec.ts`, `NoteActions.spec.ts`, `NoteBulkBar.spec.ts`.
- `web/e2e/danger_dialog.spec.ts` : couleur et contraste du bouton dans les 12 thèmes, nom du carnet dans le texte.
