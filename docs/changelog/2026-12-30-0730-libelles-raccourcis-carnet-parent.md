# 2026-12-30

## Raccourcis lisibles par les lecteurs d'écran et choix du carnet parent (#32, première partie)

- **Noms de touches** : les lecteurs d'écran reçoivent les noms des touches dans la langue de l'interface (« Contrôle Majuscule Flèche haut », « G puis A ») au lieu des symboles affichés (⌘, ⇧, ␣, ↵), qu'ils sautent ou lisent mal. Vaut partout où un raccourci s'affiche en touches (palette, Paramètres › Raccourcis) et pendant la saisie d'un nouveau raccourci. L'affichage ne change pas.
- **Textes des modèles** : Paramètres › Notes annonce les raccourcis en vigueur du sélecteur de modèles, y compris personnalisés, au lieu de « Ctrl/Cmd+T » écrit en dur. Sans raccourci, le texte n'en cite aucun.
- **Carnet parent** : la fenêtre « Nouveau carnet » / « Modifier le carnet » propose une liste avec recherche. Échap ferme la liste sans fermer la fenêtre, Entrée choisit sans valider le formulaire.
- **Listes avec recherche** : le panneau s'affiche désormais au-dessus de tout (popover natif) et s'ouvre vers le haut quand la place manque en dessous ; une fenêtre ou une colonne qui défile ne le coupe plus.

Fichiers créés : `web/src/composables/useKeyNames.ts`, `web/src/composables/useAnchoredPanel.ts`, `web/src/composables/useTemplatePickerKeys.ts`, `web/e2e/notebook_parent.spec.ts`. Nouvelles clés `shortcuts.keys.*`, `templates.settings.descriptionNoKeys`, `templates.gallery.showInPickerHintNoKeys`.
