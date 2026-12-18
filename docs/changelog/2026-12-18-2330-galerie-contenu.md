# 2026-12-18

## Galerie de modèles : contenu par thème (#240)

Contenu de la galerie de modèles (SPEC §8.6, parapluie #236), dans `web/src/templates_catalog/catalog_fr.ts` et `catalog_en.ts`. Il y a 30 modèles, dont 21 nouveaux, avec les mêmes clés en français et en anglais. Tous les textes sont de notre rédaction.

- **Travail et réunions** : notes de réunion, entretien individuel, rétrospective, compte rendu de décision, objectifs du trimestre (OKR).
- **Développement logiciel** : rapport de bug, spécification de fonctionnalité, revue de code, tâche pour un agent, plan d'implémentation.
- **Personnel et journal** : rapport du jour, bilan de la semaine, bilan du mois, objectif personnel.
- **Études et apprentissage** : notes de cours, note de lecture, note de concept, fiche de révision.
- **Écriture et contenu** : article de blog, numéro de newsletter, brief de contenu, spécification de page.
- **Vie pratique** : recette, préparer un voyage, projet maison, séance de sport.
- **Freelance et business** : fiche client, brief de mission et devis, suivi de prospect, appel commercial.

Chaque modèle a :

- un titre de note, souvent daté (`{{date:YYYY-MM-DD}}`, `{{date:MMMM YYYY}}`) ;
- un tag traduit et, quand c'est utile, un statut ;
- un bloc `<!-- agent: … -->`, retiré des notes créées.

Aucun modèle n'impose de carnet. Les blocs destinés aux agents n'enregistrent jamais de données bancaires ni de mots de passe, et ne donnent aucun conseil médical.

Vérifications (Vitest) :

- chaque thème a de 3 à 5 modèles ;
- dans chaque langue, un modèle par thème est rendu à une date fixe, avec le titre, les tags et le statut attendus et sans carnet ;
- un même nom de tag désigne les mêmes modèles dans les deux langues (le cours anglais est tagué `class`, `lecture` reste la note de lecture française) ;
- un modèle date le titre de sa note de la même façon dans les deux langues (le bilan de la semaine : « Bilan de la semaine {{date:YYYY-MM-DD}} » / « Weekly review … ») ;
- la tâche pour un agent n'a que le tag `agent` (le tag `brief` reste aux briefs d'écriture) ;
- les tests de la galerie suivent le nouveau contenu, comme le parcours Playwright.
