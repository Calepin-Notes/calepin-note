# 2026-12-10

## Interface plus dense et thème de couleurs Graphite (#61)

- **SPEC et brief amendés** : SPEC §8 ajoute deux exceptions décidées : une interface dense, et un thème de couleurs optionnel, Graphite (gris neutres, accent bleu). SPEC §8.9, §8 bis et `docs/brand-brief.md` décrivent la nouvelle densité et le jeton `selected`.
- **Densité** : texte d'interface de 14 px sur des lignes de 20 px (posé sur `body` : le `rem` reste à 16 px) (`--text-ui`, `--leading-ui`, utilitaire `text-ui`), rayons de 7 px pour les contrôles et de 12 px pour les grands blocs, bordures de 1 px partout. Sur écran tactile (`pointer-coarse:`), les zones tactiles gardent 44 px ; à la souris, boutons et lignes font 28 px.
- **Mise en page** : les trois colonnes sont accolées, sans carte arrondie ni marge entre elles. Elles sont séparées par un filet de 1 px, qui sert aussi de poignée de redimensionnement (`ColumnResizer`).
- **Liste de notes** : chaque note est une ligne pleine largeur avec un filet inférieur. Elle affiche le chemin du carnet, le titre en gras, puis la date en `coral-deep`, le statut et les tags. La note ouverte a un fond `selected`. Sur la ligne sélectionnée ou survolée, la date passe en `cocoa-soft` : `coral-deep` n'y atteint pas 4,5:1 dans Calepin clair.
- **Barre latérale** : lignes compactes, élément actif sur fond `selected`, compteurs et titres de section atténués.
- **Composants de base** : boutons à 7 px de rayon (plus de pilule), champs, menus et fenêtres resserrés. Les menus flottants ont une ombre légère (`--shadow-float`). Barres de défilement fines et contour de focus translucide.
- **Jeton `selected`** : fond de la ligne sélectionnée. Calepin clair : `outline` ; Calepin sombre : #4A3B22.
- **Thème Graphite** (clair et sombre) : gris neutres et accent bleu (`graphiteLightColors`, `graphiteDarkColors` dans `shared/src/brand.ts`).
  - Valeurs issues de la palette Tailwind CSS (licence MIT).
  - Deux écarts pour garder le texte atténué à 4,5:1 : la sélection est en slate-200 (slate-800 en sombre), et `coral-deep` est blue-700.
- **Choix du thème** :
  - réglage « Thème de couleurs » (Calepin / Graphite) dans Réglages > Apparence, au-dessus de « Clair ou sombre » ;
  - choix gardé sur l'appareil (`appearance.palette` dans localStorage) ;
  - nouvelle commande de palette « Basculer entre les thèmes de couleurs Calepin et Graphite » (`app.toggleThemeFamily`).
- **Noms de thème** : `light`, `dark`, `graphite-light` et `graphite-dark` (attribut `data-theme`). Les nouveaux helpers `isDarkTheme`, `themeOf` et `themeFamilyOf` sont utilisés par le logo, les diagrammes Mermaid, la coloration Shiki et la variante Tailwind `dark:`.
- **Tests** :
  - contrastes vérifiés pour les quatre thèmes, y compris sur `selected` ;
  - e2e : choix de Graphite et persistance après rechargement ;
  - axe sur les quatre thèmes ;
  - cibles de 44 px en tactile et lignes compactes à la souris.
- **Tests de bout en bout plus rapides** (la CI dépassait sa limite de 15 min) :
  - les tests chromium chargent eux aussi le build de production servi par `vite preview` (service worker bloqué). Seul AdonisJS est démarré, sans serveur de dev Vite ;
  - Graphite n'est vérifié par axe que sur la connexion et l'écran principal : ses contrastes sont déjà testés en unitaire ;
  - limite du job CI portée à 20 min, par sécurité.
- **Tests de bout en bout plus stables** :
  - `signUp` attend que le carnet par défaut atteigne le serveur, sinon chaque appareil suivant créait son propre Inbox ;
  - le test d'accessibilité attend Inbox avant « New note » ;
  - `openSignedIn` attend l'abonnement temps réel, dont la réponse renouvelait le cookie que le test de session expirée venait d'effacer ;
  - les liens reçus par e-mail s'ouvrent sur l'application testée.
