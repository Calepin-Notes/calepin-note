# 2026-12-10

## Nouveaux thèmes de couleurs et sélecteur visuel de thèmes (#79)

- **SPEC et brief amendés** : SPEC §5 (`users.theme`, `users.theme_step_seen_at`), §8 (exception : palettes ouvertes sous leur nom et leur licence), §8.9 (six thèmes, thème gardé sur le compte, sélecteur visuel, étape « Personnalisez »), §8 bis et §11 (phase 10). `docs/brand-brief.md` liste les palettes, leurs auteurs, leurs licences et les règles d'ajustement.
- **Quatre nouveaux thèmes**, chacun en clair et en sombre : Nord, Solarized, Catppuccin (Latte et Mocha) et Gruvbox. Calepin reste le thème par défaut ; Graphite est inchangé.
  - Palettes ouvertes sous licence MIT, utilisées sous leur propre nom. Nom, auteur, licence et source sont consignés dans `themeCredits` (`shared/src/brand.ts`).
  - Noms de thème (`data-theme`) : `nord-light`, `nord-dark`, `solarized-light`, `solarized-dark`, `catppuccin-light`, `catppuccin-dark`, `gruvbox-light`, `gruvbox-dark`.
  - Chaque jeton prend la couleur de la palette qui tient son rôle. Quand elle n'atteint pas 4,5:1 (texte) ou 3:1 (formes), elle est ajustée au plus juste et marquée « adjusted » ; les quatre pastels de classement mélangent un accent avec le fond (« mixed »).
  - Écarts notables : Solarized prend base02 (base2 en sombre) comme texte courant ; Catppuccin Latte assombrit « text » pour le texte courant, afin que les teintes de syntaxe de l'éditeur restent lisibles.
  - L'interface, l'éditeur, l'aperçu, les diagrammes Mermaid et la couleur du navigateur (`theme-color`) suivent les jetons du thème. La coloration du code garde `github-light` et `github-dark` (issue de suivi ouverte).
- **`shared/src/brand.ts`** : `themeFamilies` compte six familles ; `themeNames`, `themeAppearance` et `themeColors` en sont dérivés. Nouveaux : `defaultThemeFamily`, `isThemeFamily`, `themeAppearances`, `appearanceOf`, `themeCredits` et les huit palettes (`nordLightColors`, etc.).
- **Thème gardé sur le compte** (il suit l'utilisateur sur tous ses appareils) :
  - migration `add_theme_to_users_table` : colonnes `users.theme` (nulle tant qu'aucun thème n'est choisi, contrainte sur les familles connues) et `users.theme_step_seen_at` ;
  - `AuthUser` gagne `theme` (`ThemeFamily | null`) et `themeStepSeen` (booléen) ;
  - `PATCH /api/account` accepte `theme` et `themeStepSeen: true` ; tous ses champs deviennent optionnels (`timeZone` compris) et seuls les champs fournis changent ;
  - à la connexion, le thème du compte s'applique à l'appareil. Un compte sans thème reprend celui de l'appareil s'il n'est pas Calepin : les comptes existants gardent ainsi leur choix actuel ;
  - un choix fait hors ligne est gardé sur l'appareil (`account.pendingUpdate` dans localStorage) et envoyé au retour du réseau, au prochain chargement ou à la prochaine connexion ;
  - le mode (système, clair, sombre) reste propre à chaque appareil (`appearance.theme`), et `appearance.palette` garde la copie locale du thème pour le premier affichage.
- **Sélecteur visuel** (`web/src/components/theme/ThemePicker.vue`, `ThemePreview.vue`) :
  - une carte par thème, avec une miniature de note (titre, gras, italique, code, lien, citation) dessinée avec les jetons du thème ;
  - une carte par mode ; « Comme le système » montre la moitié claire et la moitié sombre du thème choisi ;
  - un clic applique aussitôt le choix ; la carte choisie porte une coche en plus de sa bordure ;
  - deux groupes de boutons radio natifs : flèches du clavier, légendes lues par les lecteurs d'écran, deux colonnes sur téléphone ;
  - pour dessiner un thème dans un autre, chaque thème (clair compris) redéfinit ses variables sous `[data-theme='<nom>']`, sur n'importe quel élément.
- **Étape « Personnalisez »** (`/welcome`, `web/src/pages/app/WelcomePage.vue`) :
  - affichée une seule fois par compte, à la première entrée dans l'application une fois l'adresse e-mail vérifiée (lien de vérification ou de réinitialisation du mot de passe) ;
  - « Suivant » garde le choix ; « Passer » revient à Calepin et au mode du système ;
  - les comptes existants ne la voient pas (la migration les marque comme l'ayant vue) ;
  - elle fonctionne hors ligne : l'étape est notée comme vue sur l'appareil, puis enregistrée sur le compte.
- **Réglages > Apparence** : le sélecteur visuel remplace les deux listes d'options. Les libellés des thèmes sont leurs noms (« Calepin », « Graphite », « Nord »…), dans `web/src/locales/*/theme.json`.
- **Palette de commandes** : `app.toggleThemeFamily` passe au thème de couleurs suivant, dans l'ordre du sélecteur (« Passer au thème de couleurs suivant »).
- **Tests** :
  - shared : contrastes des douze thèmes, dont deux nouveaux contrôles (teintes de syntaxe de l'éditeur, `coral-deep` sur la ligne sélectionnée), licences des palettes ;
  - serveur : service, transformer et route du compte (thème, étape vue, validation, cloisonnement, session requise) ;
  - web (Vitest) : sélecteur, miniature, étape d'accueil, section Apparence, `useTheme`, store d'authentification (reprise du thème du compte, choix hors ligne, renvoi), helpers ;
  - Playwright : choix à la première entrée, choix dans les réglages, persistance après rechargement, reprise sur un autre appareil, clavier, commande de palette ;
  - axe : connexion, écran principal et réglages sur les douze thèmes, étape d'accueil en clair et en sombre. Chaque thème a son compte de test, puisque le thème appartient au compte.
