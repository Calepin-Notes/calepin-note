# 2026-12-10

## Analyse du design de l'application de référence et écarts (#91)

- **Nouveau document** `docs/reference-app-design-analysis.md` : fondations et composants observés dans l'application de référence, table de correspondance avec les jetons de Calepin Notes, et écarts constatés sur des captures d'écran (déjà en place, à faire avec numéro d'issue, proposé pour la SPEC, assumé). Rédigé en termes neutres.
- **Table de correspondance corrigée** : bordures de 1 px, rayons de 7 px et 12 px, ligne sélectionnée sur fond `selected`, thème Graphite optionnel. L'analyse d'origine datait d'avant la passe de densité (#61).
- **SPEC amendée** (trois ajouts décidés le 10 décembre 2026) :
  - §8.1 : la barre latérale contient « Toutes les notes » et une entrée « Modèles » ;
  - §8.6 : le bouton « Nouvelle note » ouvre le sélecteur de modèles, la note vide en premier choix ; l'entrée « Modèles » ouvre la gestion des modèles ;
  - §8.7 : commande de connexion pour Claude Code et pour Codex, configuration JSON pour les autres agents.
- **Brief de marque** : le commentaire du jeton `outline` disait « bordures de 2 px » ; il dit maintenant 1 px, comme le reste du brief.
- **CLAUDE.md** : phase 8 marquée fusionnée, lien vers le nouveau document.
- Documentation seule, aucun changement de code. Le code suit dans #92, #93, #94 et #83.
