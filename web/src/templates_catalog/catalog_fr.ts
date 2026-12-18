import type { CatalogTemplate } from './catalog'

/** French copy of the template gallery (see `catalog.ts`). */
export const catalogFr: readonly CatalogTemplate[] = [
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
    key: 'agent-task',
    theme: 'dev',
    title: 'Tâche pour un agent',
    description: "Le brief d'une tâche confiée à un agent, avec son compte rendu.",
    body: `---
title: "Tâche : "
tags: [agent, brief]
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
    theme: 'dev',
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
]
