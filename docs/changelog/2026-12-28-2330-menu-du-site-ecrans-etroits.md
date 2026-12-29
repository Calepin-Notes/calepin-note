# 2026-12-28 : menu du site sur les écrans étroits (#337)

- Sous 1024 px, l'en-tête du site a un menu (accueil et page Agents IA, fr et en) : Fonctionnalités, Agents IA, Thèmes, Télécharger, Questions. Ces liens disparaissaient sans remplacement.
- Sur téléphone, le lien vers l'autre langue passe dans ce menu, faute de place dans l'en-tête, qui tient désormais aussi à 320 px.
- Sans script : `details` / `summary`. Le menu reste donc ouvert après un lien vers une section de la page ; la section s'arrête sous le menu (`scroll-margin-top` dans `site/src/styles/global.css`).
- Composant : `site/src/components/SiteHeader.astro`.
