# 2026-12-29 : changer la couleur d'un tag

La couleur d'un tag était tirée au hasard à sa création, sans moyen d'en changer. Elle se choisit maintenant dans la fenêtre « Modifier le tag » (barre latérale, menu du tag).

- **Choix** : les quatre pastels de la SPEC §8 bis (menthe, lavande, rose, soleil), chacun avec sa pastille et son nom. Un tag créé garde une couleur attribuée d'office.
- **Enregistrement** : `tags.edit(id, { name, color })` remplace `tags.rename()` ; nom et couleur changent ensemble, ou pas du tout si le nom est déjà pris. Serveur et synchronisation inchangés : `color` était déjà un champ synchronisé.
- `BaseRadioGroup` : emplacement `icon`, dessiné avant le libellé de chaque choix (exemple dans `/design-system`).
- Tests : `tags.spec.ts`, `TagDialog.spec.ts`, `BaseRadioGroup.spec.ts`, parcours dans `web/e2e/notes.spec.ts`.
