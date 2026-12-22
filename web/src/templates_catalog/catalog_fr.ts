import type { CatalogTemplate } from './catalog'

/** French copy of the template gallery (see `catalog.ts`). */
export const catalogFr: readonly CatalogTemplate[] = [
  {
    key: 'meeting-notes',
    theme: 'work',
    title: 'Notes de réunion',
    description: 'Participants, ordre du jour, décisions et actions à suivre.',
    body: `---
title: "Réunion {{date:YYYY-MM-DD}} : "
tags: [réunion]
---

<!-- agent: note les décisions telles qu'elles ont été prises, sans les
reformuler. Chaque action a un responsable et, si elle a été dite, une
échéance. -->
# {{title}}

- Date : {{date}}
- Participants :

## Ordre du jour

1. 

## Notes

## Décisions

- 

## Actions

- [ ] Qui : quoi, pour quand
`,
  },
  {
    key: 'one-on-one',
    theme: 'work',
    title: 'Entretien individuel',
    description: 'Le point régulier entre deux personnes : nouvelles, sujets, retours et suites.',
    body: `---
title: "Point individuel {{date:YYYY-MM-DD}}"
tags: [entretien]
---

<!-- agent: reprends en tête de « Sujets » les suites restées ouvertes au
point précédent. Garde séparés les sujets de chacun. -->
# {{title}}

## Nouvelles

## Ses sujets

- 

## Mes sujets

- 

## Retours

## Suites

- [ ] 
`,
  },
  {
    key: 'retrospective',
    theme: 'work',
    title: 'Rétrospective',
    description: "Ce qui a marché, ce qui a coincé et ce que l'équipe change.",
    body: `---
title: "Rétro {{date:YYYY-MM-DD}}"
tags: [rétro]
---

<!-- agent: regroupe les remarques semblables sans en effacer aucune. Trois
changements au plus, chacun avec un responsable. -->
# {{title}}

## Suivi de la dernière rétro

- 

## Ce qui a bien marché

- 

## Ce qui a coincé

- 

## Ce qu'on essaie la prochaine fois

- [ ] 
`,
  },
  {
    key: 'decision-record',
    theme: 'work',
    title: 'Compte rendu de décision (ADR)',
    description: 'Une décision, son contexte et les options écartées.',
    body: `---
title: "Décision {{date:YYYY-MM-DD}} : "
tags: [décision]
status: completed
---

<!-- agent: une décision par note. Note les options écartées et pourquoi ; une
décision n'est jamais réécrite après coup, une nouvelle note la remplace. -->
# {{title}}

## Contexte

## Décision

## Options étudiées

| Option | Pour | Contre |
| --- | --- | --- |
|  |  |  |

## Conséquences
`,
  },
  {
    key: 'quarterly-goals',
    theme: 'work',
    title: 'Objectifs du trimestre (OKR)',
    description: 'Quelques objectifs, leurs résultats mesurables et où vous en êtes.',
    body: `---
title: "OKR : "
tags: [objectifs]
status: active
---

<!-- agent: un objectif dit où aller, un résultat clé se mesure. Mets à jour
la colonne « Actuel » sans toucher aux cibles. -->
# {{title}}

Rédigé le {{date}}.

## Objectif 1

| Résultat clé | Départ | Cible | Actuel |
| --- | --- | --- | --- |
|  |  |  |  |

## Objectif 2

| Résultat clé | Départ | Cible | Actuel |
| --- | --- | --- | --- |
|  |  |  |  |

## Points d'étape

- 
`,
  },
  {
    key: 'bug-report',
    theme: 'dev',
    title: 'Rapport de bug',
    description: 'Ce qui se passe, ce qui devrait se passer et les étapes pour reproduire.',
    body: `---
title: "Bug : "
tags: [bug]
status: active
---

<!-- agent: remplis chaque section à partir de ce que dit l'utilisateur. Garde
des étapes numérotées et minimales. Ne devine jamais le comportement attendu :
demande-le. -->
# {{title}}

Signalé le {{date}}.

## Ce qui se passe

## Ce qui devrait se passer

## Étapes pour reproduire

1. 

## Environnement

- Version :
- Appareil et navigateur :

## Pistes

- [ ] 
`,
  },
  {
    key: 'feature-spec',
    theme: 'dev',
    title: 'Spécification de fonctionnalité',
    description: "Problème, proposition, hors périmètre et critères d'acceptation.",
    body: `---
title: "Fonctionnalité : "
tags: [fonctionnalité]
status: active
---

<!-- agent: écris pour quelqu'un qui n'a pas suivi la discussion. Dis ce qui
est hors périmètre. Liste les questions ouvertes au lieu de les trancher. -->
# {{title}}

## Problème

Qui est concerné, et que cherche-t-il à faire ?

## Proposition

## Hors périmètre

## Critères d'acceptation

- [ ] 

## Questions ouvertes

- 
`,
  },
  {
    key: 'code-review',
    theme: 'dev',
    title: 'Revue de code',
    description: 'Ce que fait le changement, les points à corriger et les suggestions.',
    body: `---
title: "Revue : "
tags: [revue de code]
status: active
---

<!-- agent: cite le fichier et la ligne pour chaque remarque. Sépare ce qui
bloque la fusion de ce qui relève d'une préférence. -->
# {{title}}

- Lien :
- Auteur :
- Relu le : {{date}}

## Ce que fait le changement

## À corriger avant de fusionner

- [ ] 

## Suggestions

- 

## Questions

- 
`,
  },
  {
    key: 'agent-task',
    theme: 'agents',
    title: 'Tâche pour un agent',
    description: "Le brief d'une tâche confiée à un agent, avec son compte rendu.",
    body: `---
title: "Tâche : "
tags: [agent]
status: active
---

<!-- agent: cette note est ton brief. Lis-la en entier avant de commencer, ne
travaille que sur ce qu'elle liste, coche chaque étape une fois finie et écris
ce que tu as fait sous « Compte rendu ». Passe le statut à completed à la fin,
ou à on_hold avec ta question si tu es bloqué. -->
# {{title}}

## Objectif

## Contexte

Fichiers, pages et notes à lire d'abord.

## Étapes

- [ ] 

## Contraintes

- 

## Compte rendu
`,
  },
  {
    key: 'implementation-plan',
    theme: 'agents',
    title: "Plan d'implémentation",
    description: 'Exigences, état actuel et phases, relus avant de coder.',
    body: `---
title: "Plan : "
tags: [plan]
status: active
---

<!-- agent: écris le plan avant tout changement. Remplis « Exigences » à
partir de la demande, « État actuel » à partir de ce que tu as réellement lu
(nomme les fichiers), puis découpe le travail en phases assez petites pour
être vérifiées une à une. Arrête-toi là et attends : l'utilisateur relit et
annote cette note. Quand on te demande de travailler à partir d'elle, suis les
phases dans l'ordre, coche chaque étape une fois faite et passe le statut à
completed à la fin. -->
# {{title}}

Rédigé le {{date}}.

## Exigences

- 

## État actuel

## Phases

### Phase 1

- [ ] 

### Phase 2

- [ ] 

## Risques et questions ouvertes

- 

## Notes de relecture
`,
  },
  {
    key: 'project-context',
    theme: 'agents',
    title: 'Contexte du projet',
    description:
      "Ce qu'est un projet, où sont les choses et ses conventions : la première note que lit un agent.",
    body: `---
title: "Contexte : "
tags: [contexte]
---

<!-- agent: cette note est le contexte d'un projet, lu avant toute tâche.
Garde-la courte et factuelle. N'écris que ce que tu as vérifié toi-même (nomme
les fichiers ou les notes), corrige une ligne qui n'est plus vraie plutôt que
d'en ajouter une, et n'écris jamais de mot de passe ni de clé ici. -->
# {{title}}

Mis à jour le {{date}}.

## Ce que c'est

## Où sont les choses

- 

## Conventions

- 

## À ne pas toucher

- 

## Questions ouvertes

- 
`,
  },
  {
    key: 'research-notes',
    theme: 'agents',
    title: 'Notes de recherche',
    description: 'Ce qui a été lu, ce qui est établi et ce qui reste incertain, sur une question.',
    body: `---
title: "Recherche : "
tags: [recherche]
---

<!-- agent: une question par note. Liste ce que tu as réellement lu sous
« Sources » (fichiers, notes, pages, avec leur adresse), sépare les faits de
tes propres conclusions, et dis clairement ce que tu n'as pas pu vérifier.
N'invente ni chiffres ni citations. -->
# {{title}}

Rédigé le {{date}}.

## Question

## Sources

- 

## Ce qui est établi

- 

## Ce qui reste incertain

- 

## Conclusion
`,
  },
  {
    key: 'session-handoff',
    theme: 'agents',
    title: 'Passation de session',
    description: 'Où en est le travail en fin de session, pour qui le reprend.',
    body: `---
title: "Passation {{date:YYYY-MM-DD}} : "
tags: [passation]
status: active
---

<!-- agent: écris cette note en fin de session, pour l'agent ou la personne
qui reprend le travail sans ta mémoire. Dis ce qui est fait et vérifié, ce qui
est commencé mais pas fini, et la toute prochaine étape. Nomme les fichiers,
les branches et les notes concernés. Celui qui reprend le travail passe le
statut à completed. -->
# {{title}}

## Fait

- 

## En cours

- 

## Prochaine étape

## À savoir avant de commencer

- 
`,
  },
  {
    key: 'daily-report',
    theme: 'personal',
    title: 'Rapport du jour',
    description: 'Ce qui est fait, ce qui bloque et la suite.',
    body: `---
title: "{{date:YYYY-MM-DD}} Rapport du jour"
tags: [journal]
---

<!-- agent: des puces courtes, des faits seulement. Reprends ce qui restait
dans « Ensuite » du rapport précédent. -->
# {{date:dddd DD MMMM YYYY}}

## Fait

- 

## Bloqué

- 

## Ensuite

- [ ] 
`,
  },
  {
    key: 'weekly-review',
    theme: 'personal',
    title: 'Bilan de la semaine',
    description: "Ce qui s'est passé, ce que vous en retenez et la semaine qui vient.",
    body: `---
title: "Bilan de la semaine {{date:YYYY-MM-DD}}"
tags: [bilan]
---

<!-- agent: appuie-toi sur les rapports du jour de la semaine s'il y en a :
résume, ne recopie pas. -->
# {{title}}

## Ce qui s'est passé

- 

## Ce qui m'a plu

- 

## Ce qui m'a pesé

- 

## Pour la semaine prochaine

- [ ] 
`,
  },
  {
    key: 'monthly-review',
    theme: 'personal',
    title: 'Bilan du mois',
    description: 'Le mois en quelques lignes : temps forts, chiffres et cap pour le suivant.',
    body: `---
title: "Bilan {{date:MMMM YYYY}}"
tags: [bilan]
---

<!-- agent: appuie-toi sur les bilans de la semaine du mois. Garde les
chiffres que donne l'utilisateur, n'en calcule pas d'autres. -->
# {{title}}

## Temps forts

- 

## Ce qui n'a pas avancé

- 

## En chiffres

- 

## Cap pour le mois prochain

- [ ] 
`,
  },
  {
    key: 'personal-goal',
    theme: 'personal',
    title: 'Objectif personnel',
    description: 'Ce que vous voulez atteindre, pourquoi, et les premiers pas.',
    body: `---
title: "Objectif : "
tags: [objectifs]
status: active
---

<!-- agent: aide à rendre l'objectif concret et daté, sans le juger. Propose
des premiers pas petits. -->
# {{title}}

## Ce que je veux

## Pourquoi c'est important

## À quoi je verrai que c'est atteint

## Premiers pas

- [ ] 

## Points d'étape

- 
`,
  },
  {
    key: 'lecture-notes',
    theme: 'learning',
    title: 'Notes de cours',
    description: 'Le cours en notes structurées, avec les questions à poser.',
    body: `---
title: "Cours {{date:YYYY-MM-DD}} : "
tags: [cours]
---

<!-- agent: garde l'ordre du cours. Recopie les définitions mot pour mot quand
elles ont été dictées, et signale ce qui est incertain. -->
# {{title}}

- Matière :
- Enseignant :

## Plan du cours

1. 

## Notes

## Définitions

- **Terme** : 

## Questions à poser

- 

## À revoir

- [ ] 
`,
  },
  {
    key: 'reading-note',
    theme: 'learning',
    title: 'Note de lecture',
    description: 'Source, idées clés, citations et ce que vous en retenez.',
    body: `---
title: "Lecture : "
tags: [lecture]
---

<!-- agent: garde les citations exactes, avec leur page ou leur lien. Sépare
ce que dit l'auteur de ce qu'en pense l'utilisateur. -->
# {{title}}

- Source :
- Auteur :
- Lu le : {{date}}

## En trois phrases

## Idées clés

- 

## Citations

> 

## Ce que j'en retiens
`,
  },
  {
    key: 'concept-note',
    theme: 'learning',
    title: 'Note de concept',
    description: 'Un concept expliqué simplement, avec un exemple.',
    body: `---
title: "Concept : "
tags: [concept, à revoir]
---

<!-- agent: explique comme à un débutant, avec un exemple concret. Relie les
notes voisines avec [[ ]] quand elles existent. -->
# {{title}}

## En une phrase

## Comment ça marche

## Exemple

## Notes liées

- 
`,
  },
  {
    key: 'revision-sheet',
    theme: 'learning',
    title: 'Fiche de révision',
    description: "L'essentiel d'un chapitre sur une page, avec des questions d'entraînement.",
    body: `---
title: "Fiche : "
tags: [révision]
---

<!-- agent: tiens sur une page. Écris les questions pour qu'on puisse y
répondre sans relire le cours, et mets les réponses à part. -->
# {{title}}

## À retenir

- 

## Formules et définitions

## Erreurs fréquentes

- 

## Questions d'entraînement

1. 

## Réponses

1. 
`,
  },
  {
    key: 'blog-post',
    theme: 'writing',
    title: 'Article de blog',
    description: 'Un article du titre à la conclusion : idée, plan, brouillon et relecture.',
    body: `---
title: "Article : "
tags: [article]
status: active
---

<!-- agent: écris dans la voix de l'utilisateur, à partir de ses notes.
N'invente ni chiffres, ni citations, ni sources. -->
# {{title}}

- Public :
- Idée en une phrase :

## Plan

1. 

## Brouillon

## Avant de publier

- [ ] Titre et chapô relus
- [ ] Liens vérifiés
- [ ] Images avec texte alternatif
`,
  },
  {
    key: 'newsletter-issue',
    theme: 'writing',
    title: 'Numéro de newsletter',
    description: "Le sujet du numéro, les liens à partager et l'appel à l'action.",
    body: `---
title: "Newsletter {{date:MMMM YYYY}}"
tags: [newsletter]
status: active
---

<!-- agent: un seul sujet principal. Pour chaque lien, une phrase qui dit
pourquoi le lire. -->
# {{title}}

## Objet de l'e-mail

## Introduction

## Sujet principal

## Liens à partager

- [Titre](https://) : pourquoi le lire

## Appel à l'action

## Avant l'envoi

- [ ] Envoi de test relu
- [ ] Liens vérifiés
`,
  },
  {
    key: 'content-brief',
    theme: 'writing',
    title: 'Brief de contenu',
    description: 'Pour qui, pourquoi et sous quelle forme : de quoi écrire sans aller-retour.',
    body: `---
title: "Brief : "
tags: [brief]
---

<!-- agent: remplis à partir de la demande. Ce qui manque devient une question
ouverte, jamais une supposition. -->
# {{title}}

- Format :
- Longueur :
- Échéance :

## Public

## Objectif

## Message clé

## Points à couvrir

- 

## Sources

- 

## Ton et contraintes

## Questions ouvertes

- 
`,
  },
  {
    key: 'page-spec',
    theme: 'writing',
    title: 'Spécification de page',
    description: "Le but, les sections et les textes d'une page à construire.",
    body: `---
title: "Page : "
tags: [brief]
---

<!-- agent: décris la page pour la personne qui la construira : son but, ses
sections de haut en bas, puis les textes. N'invente ni chiffres ni
citations. -->
# {{title}}

## But

## Sections

1. 

## Textes

## À vérifier avant de publier

- [ ] 
`,
  },
  {
    key: 'recipe',
    theme: 'life',
    title: 'Recette',
    description: 'Ingrédients, étapes et vos ajustements pour la prochaine fois.',
    body: `---
title: "Recette : "
tags: [recette]
---

<!-- agent: garde les quantités et les unités de la source. Une action par
étape. -->
# {{title}}

- Nombre de personnes :
- Préparation :
- Cuisson :

## Ingrédients

- 

## Étapes

1. 

## Mes ajustements

- 
`,
  },
  {
    key: 'trip-plan',
    theme: 'life',
    title: 'Préparer un voyage',
    description: 'Dates, trajets, hébergement, programme et liste à emporter.',
    body: `---
title: "Voyage : "
tags: [voyage]
status: active
---

<!-- agent: rassemble les réservations dans le tableau des trajets. Ne note
jamais de numéro de carte ni de mot de passe. -->
# {{title}}

- Dates :
- Voyageurs :

## Trajets

| Quand | De | À | Réservation |
| --- | --- | --- | --- |
|  |  |  |  |

## Hébergement

## Programme

- 

## À emporter

- [ ] Papiers d'identité
- [ ] Chargeurs

## Budget
`,
  },
  {
    key: 'home-project',
    theme: 'life',
    title: 'Projet maison',
    description: 'Travaux ou aménagement : mesures, achats, devis et étapes.',
    body: `---
title: "Projet : "
tags: [maison]
status: active
---

<!-- agent: garde les mesures avec leur unité. Compare les devis poste par
poste. -->
# {{title}}

## Ce qu'on veut faire

## Mesures

- 

## Achats

| Article | Où | Prix | Acheté |
| --- | --- | --- | --- |
|  |  |  |  |

## Devis

- 

## Étapes

- [ ] 
`,
  },
  {
    key: 'workout-log',
    theme: 'life',
    title: 'Séance de sport',
    description: 'Exercices, séries et ressenti, séance après séance.',
    body: `---
title: "Séance {{date:YYYY-MM-DD}}"
tags: [sport]
---

<!-- agent: compare avec les séances précédentes quand elles existent. Aucun
conseil médical. -->
# {{title}}

- Durée :
- Énergie (1 à 5) :

## Exercices

| Exercice | Séries | Répétitions | Charge |
| --- | --- | --- | --- |
|  |  |  |  |

## Ressenti

## Pour la prochaine fois

- 
`,
  },
  {
    key: 'client-sheet',
    theme: 'business',
    title: 'Fiche client',
    description: 'Contacts, contexte, missions et historique des échanges.',
    body: `---
title: "Client : "
tags: [client]
---

<!-- agent: ajoute chaque échange, daté, à « Historique ». Ne recopie jamais
de données bancaires. -->
# {{title}}

## Contacts

| Nom | Rôle | E-mail | Téléphone |
| --- | --- | --- | --- |
|  |  |  |  |

## Contexte

## Missions

- 

## Conditions

- Tarif :
- Paiement :

## Historique

- {{date}} : 
`,
  },
  {
    key: 'mission-brief',
    theme: 'business',
    title: 'Brief de mission et devis',
    description: 'Le besoin du client, le périmètre et les lignes du devis.',
    body: `---
title: "Mission : "
tags: [mission]
status: active
---

<!-- agent: reformule le besoin avec les mots du client. Ce qui n'est pas
listé dans « Inclus » est hors devis. -->
# {{title}}

- Client :
- Demande reçue le : {{date}}

## Besoin

## Périmètre

### Inclus

- 

### Non inclus

- 

## Livrables et calendrier

| Livrable | Échéance |
| --- | --- |
|  |  |

## Devis

| Poste | Jours | Prix |
| --- | --- | --- |
|  |  |  |

## Questions pour le client

- 
`,
  },
  {
    key: 'prospect-follow-up',
    theme: 'business',
    title: 'Suivi de prospect',
    description: 'Où en est la relation, la prochaine relance et ce qui a été dit.',
    body: `---
title: "Prospect : "
tags: [prospect]
status: active
---

<!-- agent: ajoute chaque échange, daté, à « Échanges » et mets à jour la
prochaine relance. Passe le statut à completed si l'affaire est signée, à
dropped si elle est abandonnée. -->
# {{title}}

- Entreprise :
- Contact :
- Source :
- Prochaine relance :

## Besoin pressenti

## Échanges

- {{date}} : 

## Prochaine étape

- [ ] 
`,
  },
  {
    key: 'sales-call',
    theme: 'business',
    title: 'Appel commercial',
    description: 'Les besoins du prospect, ses objections et la suite convenue.',
    body: `---
title: "Appel {{date:YYYY-MM-DD}} : "
tags: [prospect]
---

<!-- agent: note les besoins et les objections avec les mots du prospect.
N'écris pas de suite qui n'a pas été convenue pendant l'appel. -->
# {{title}}

- Avec :
- Durée :

## Situation actuelle

## Besoins

- 

## Budget et délais

## Objections

- 

## Suite convenue

- [ ] 
`,
  },
]
