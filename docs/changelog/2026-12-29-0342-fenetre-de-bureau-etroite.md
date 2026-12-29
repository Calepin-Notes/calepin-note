# 2026-12-29 : fenêtre de bureau étroite, menu de la note (#339)

Application de bureau seulement ; le web ne change pas, sur téléphone, tablette ou ordinateur.

- **De 600 à 1000 px, deux colonnes** : la liste et la note, au lieu de la disposition du téléphone. La barre latérale est repliée ; le bouton « Afficher la barre latérale » (ou son raccourci) la montre à la place de la liste, et choisir une vue ramène la liste. La colonne se resserre pour laisser au moins 340 px à la note. Sous 600 px, une colonne à la fois ; dès 1000 px, les trois colonnes reviennent telles que l'utilisateur les avait laissées.
- **Menu de la note** : entrées « Présenter » et « Ouvrir dans une fenêtre ». Le brouillon est enregistré avant. Elles n'apparaissent ni sur le web, ni dans une fenêtre de note, ni pour une note à la corbeille.
- **Listes déroulantes** : rien à faire ici, #348 a déjà donné le même dessin aux listes Langue, Statut et Carnet (fermées ; la liste ouverte reste celle du système).

## Technique

- `web/build/desktop_breakpoint.ts` : la version de bureau est construite avec le point de rupture `md` de Tailwind à 600 px ; `useScreen()` suit la même largeur, `useNarrowWindow()` dit si la fenêtre est étroite.
- `web/src/stores/layout.ts` : `isCollapsed()`, `show()` et `toggle()` valent pour les deux dispositions ; le choix fait dans une fenêtre étroite n'est pas gardé sur l'appareil.
- `web/src/composables/useColumnWidths.ts` : largeur affichée des colonnes, partagée avec l'écran de démarrage, qui dessine lui aussi deux colonnes. Au clavier, le focus passe à la colonne qui prend la place de l'autre.
- `web/src/composables/useDesktopNoteActions.ts` : présentation et fenêtre d'une note, partagées par le menu et la palette.
- Projet Playwright `desktop` : la version de bureau de la SPA dans un navigateur, le côté natif simulé par `web/e2e/desktop_app.ts`.
