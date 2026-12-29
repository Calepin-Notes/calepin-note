# 2026-12-29 : site, aperçu des liens partagés et pied de page (#338)

- **Image d'aperçu** : un lien du site partagé dans une messagerie ou un réseau social montre maintenant une image (1200 × 630), une par langue : `/social/en.png` et `/social/fr.png`. Elle est dessinée à chaque construction du site par `site/build/social_image.ts`, à partir du fichier de marque (accroche, domaine, couleurs, polices) et du logo du kit tel quel. Changer l'accroche change l'image, sans fichier à refaire.
- **Balises** : `og:image` avec son adresse complète, son type, ses dimensions et son texte de remplacement, et `twitter:card` en grand format, sur les quatre pages (`site/src/layouts/Base.astro`).
- **Contrôle après construction** : `site/scripts/check_dist.mjs` échoue si une page n'a pas d'image d'aperçu en adresse complète ou si le fichier manque. La politique de sécurité (CSP) du site ne change pas : l'image est un fichier du site.
- **Textes des maquettes** : ce sont des décorations. Ils étaient déjà masqués aux lecteurs d'écran, à côté du titre et du texte de leur section ; la règle est écrite dans `Scene.astro` et un test e2e la garde (aucun texte de moins de 12 px lu par un lecteur d'écran).
- **Pied de page** : les liens font 28 px de haut au lieu de 17 (24 au minimum).
- **Dépendances du site**, utilisées à la construction seulement : `satori` (mise en page vers SVG) et `sharp` (SVG vers PNG, déjà présent par Astro).
