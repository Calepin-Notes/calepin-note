# 2026-12-28 : une prise visible pour ajuster la largeur des colonnes (#309)

- La barre latérale et la liste des notes se redimensionnaient déjà en glissant le filet qui les borde, mais rien ne le montrait. Une prise de 4 × 32 px est maintenant visible au milieu de chaque filet.
- Au survol, pendant le glissement et au focus clavier, la prise et le filet (3 px) passent en `coral-deep`. Une infobulle dit à quoi sert le filet.
- Souris : zone de saisie de 11 px, décalée vers la droite pour laisser libre la barre de défilement de la colonne de gauche. Écran tactile : 44 × 44 px autour de la prise.
- Inchangés : largeurs minimales et maximales, flèches du clavier, largeurs gardées sur l'appareil, une seule colonne à la fois sur téléphone.
- Fichier modifié : `web/src/components/app/ColumnResizer.vue`. Test ajouté : `web/e2e/column_resize.spec.ts`.
