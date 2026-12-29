# 2026-12-29 20:20 : couleurs du code sur un appareil lent (#437)

Shiki arrête de colorer une ligne après 500 ms, sans le signaler. Sur un appareil lent ou occupé, le bloc restait alors sans couleurs, ou avec une partie seulement, jusqu'à la fin de la session.

- **Nouvel essai** : un bloc qui a dépassé cette limite s'affiche tel quel, puis est recoloré deux secondes plus tard si la note n'a pas changé (`hasCutHighlights` dans `web/src/markdown/highlighter.ts`, `usePreviewHtml`).
- **Jamais sans fin** : un bloc n'est plus retenté quand ses essais ont pris deux secondes en tout.
- **La limite reste** : une ligne de 20 000 caractères prend 0,9 s en Go et 0,6 s en C# sans elle, 0,2 à 0,5 s avec. Elle n'est pas tenue pour toutes les grammaires (Markdown : jusqu'à 8 s, limite ou non) : c'est pourquoi les essais sont bornés par le temps déjà passé et non par leur nombre.
- **Export HTML** : un essai de plus avant d'écrire le fichier.
- Les tests des couleurs (`code_theme.spec.ts`, `highlighter.spec.ts`) figent l'horloge : ils ne dépendent plus de la vitesse de la machine.
