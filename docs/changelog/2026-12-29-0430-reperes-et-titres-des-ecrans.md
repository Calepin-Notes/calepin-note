# 2026-12-29 : un repère principal et un titre par écran (#332)

L'écran des notes n'avait ni `main` ni `h1` : un lecteur d'écran ne pouvait ni sauter à la note, ni annoncer où l'on est.

- **Écran des notes** : la note est le `main` de la page ; la barre latérale reste un `aside`, la liste une région nommée. Sur téléphone, l'étape affichée est le `main`. Le lien « Aller au contenu » mène désormais à la note, plus à la liste.
- **Un seul `h1`** : le titre de la note ouverte (il suit la saisie), « Sans titre » sinon, et le nom de l'app sans note ouverte. Il n'est pas visible, le titre affiché étant un champ. Sur téléphone, le titre de la liste devient le `h1` de son étape.
- **Écran de démarrage, fenêtre de note, présentation et échec d'ouverture des notes** : un `main` et un `h1` aussi, y compris quand la note n'existe plus (la présentation n'a que le `main` le temps de lire la note).
- **Régions live relues** : synchronisation, mise à jour, nouveautés, copie, corbeille, plugins, carnets, modèles et export annoncent chacune un changement réel ; aucune n'est retirée. Un test vérifie qu'elles sont muettes au repos, sauf le bandeau de confirmation de l'e-mail, dont la région annonce le renvoi du lien.
- **axe** : `web/e2e/axe.ts` contrôle aussi les règles `landmark-*` et `page-has-heading-one`, sur tous les écrans déjà vérifiés ainsi que la fenêtre de note et la présentation.
