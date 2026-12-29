# 2026-12-29 : le logo du site sur téléphone respecte ses 140 px (#410)

Sur téléphone, l'en-tête du site affichait le logo complet sur 133 px de large. Le brief de marque demande 140 px au moins, sinon le symbole seul.

- À partir de 360 px de large : logo complet à 142 px.
- En dessous (petits téléphones) : symbole seul. Le logo complet y dépassait déjà la place disponible à côté de « Ouvrir l'app » et du menu.
- Dans tous les thèmes, clairs et sombres. Calepin sombre garde sa tuile beurre avec le symbole seul sur téléphone (#377).
- Fichier : `site/src/components/SiteHeader.astro`. Test : `web/e2e/site.spec.ts` (de 320 à 640 px, en français aussi).
