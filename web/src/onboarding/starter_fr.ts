import type { StarterContent } from './starter_content'

/** Starter content in French (see `starter_content.ts`). All text is ours. */
export const starterContentFr: StarterContent = {
  defaultProjectName: 'Mon site web',
  packs: {
    product: {
      id: 'product',
      notebooks: [
        {
          key: 'product',
          name: 'Produit',
          icon: 'briefcase',
          children: [
            { key: 'features', name: 'Fonctionnalités', icon: 'lightbulb' },
            { key: 'bugs', name: 'Bugs', icon: 'flag' },
            { key: 'decisions', name: 'Décisions', icon: 'book-open' },
            { key: 'release-notes', name: 'Notes de version', icon: 'archive' },
          ],
        },
      ],
      tags: [
        { key: 'feature', name: 'fonctionnalité', color: 'mint' },
        { key: 'bug', name: 'bug', color: 'rose' },
        { key: 'decision', name: 'décision', color: 'lavender' },
      ],
      templates: [
        {
          key: 'bug-report',
          title: 'Rapport de bug',
          body: `---
title: "Bug : "
tags: [bug]
notebook: [Produit, Bugs]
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
          title: 'Spécification de fonctionnalité',
          body: `---
title: "Fonctionnalité : "
tags: [fonctionnalité]
notebook: [Produit, Fonctionnalités]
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
          key: 'decision-record',
          title: 'Compte rendu de décision (ADR)',
          body: `---
title: "Décision {{date:YYYY-MM-DD}} : "
tags: [décision]
notebook: [Produit, Décisions]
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
      ],
      notes: [],
    },
    learning: {
      id: 'learning',
      notebooks: [
        { key: 'learning', name: 'Apprentissage', icon: 'graduation-cap' },
        { key: 'research', name: 'Recherche', icon: 'book-open' },
        { key: 'tools', name: 'Outils', icon: 'code' },
      ],
      tags: [
        { key: 'reading', name: 'lecture', color: 'sun' },
        { key: 'concept', name: 'concept', color: 'lavender' },
        { key: 'to-review', name: 'à revoir', color: 'rose' },
      ],
      templates: [
        {
          key: 'reading-note',
          title: 'Note de lecture',
          body: `---
title: "Lecture : "
tags: [lecture]
notebook: [Recherche]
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
          title: 'Note de concept',
          body: `---
title: "Concept : "
tags: [concept, à revoir]
notebook: [Apprentissage]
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
      ],
      notes: [],
    },
    journal: {
      id: 'journal',
      notebooks: [
        {
          key: 'journal',
          name: 'Journal',
          icon: 'notebook-pen',
          children: [{ key: 'year-%YEAR%', name: '%YEAR%' }],
        },
      ],
      tags: [{ key: 'journal', name: 'journal', color: 'sun' }],
      templates: [
        {
          key: 'daily-report',
          title: 'Rapport du jour',
          body: `---
title: "{{date:YYYY-MM-DD}} Rapport du jour"
tags: [journal]
notebook: [Journal, "%YEAR%"]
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
      ],
      notes: [],
    },
    'agent-project': {
      id: 'agent-project',
      notebooks: [
        {
          key: 'project-%PROJECT%',
          name: '%PROJECT%',
          icon: 'folder',
          children: [
            { key: 'design', name: 'Design' },
            { key: 'pages', name: 'Pages' },
          ],
        },
      ],
      tags: [
        { key: 'agent', name: 'agent', color: 'mint' },
        { key: 'brief', name: 'brief', color: 'lavender' },
      ],
      templates: [
        {
          key: 'agent-task',
          title: 'Tâche pour un agent',
          body: `---
title: "Tâche : "
tags: [agent, brief]
notebook: ["%PROJECT%"]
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
          key: 'page-spec',
          title: 'Spécification de page',
          body: `---
title: "Page : "
tags: [brief]
notebook: ["%PROJECT%", Pages]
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
      ],
      notes: [],
    },
    'agent-planning': {
      id: 'agent-planning',
      notebooks: [],
      tags: [{ key: 'plan', name: 'plan', color: 'mint' }],
      templates: [
        {
          key: 'implementation-plan',
          title: "Plan d'implémentation",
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
      ],
      notes: [
        {
          key: 'plan-with-your-agent',
          title: 'Planifier avec votre agent',
          notebook: null,
          tags: ['plan'],
          body: `Un exemple de travail à deux : vous planifiez une tâche avec votre agent IA dans une note, puis l'agent travaille à partir de cette note. La note est le lieu commun : chacun la lit et y écrit.

## Avant de commencer

Connectez votre agent dans **Réglages › Agents IA** : créez un jeton et collez dans votre agent la commande fournie.

## 1. Demandez un plan, dans une note

Dites à votre agent ce que vous voulez, et demandez un plan plutôt que le travail lui-même :

> Crée une note à partir du modèle « Plan d'implémentation » pour : ajouter une page de contact à mon site. Remplis les exigences, l'état actuel et les phases. Ne modifie rien d'autre pour l'instant.

Le modèle porte des instructions pour l'agent. Elles restent dans le modèle : la note créée ne les contient pas.

## 2. Relisez et annotez le plan

La nouvelle note apparaît dans votre liste, marquée comme non lue parce qu'un agent l'a écrite. Ouvrez-la et appropriez-vous-la :

- corrigez une exigence, retirez une phase, réordonnez les étapes ;
- écrivez vos remarques sous « Notes de relecture » ;
- laissez le statut sur *actif* tant que le plan se discute.

## 3. Laissez l'agent travailler à partir de la note

Quand le plan vous convient :

> Travaille à partir de la note « Plan : page de contact ». Suis les phases dans l'ordre, coche chaque étape une fois finie et passe le statut à terminé à la fin.

Pendant qu'il travaille, vous le suivez ici :

- la note clignote dans la liste quand l'agent la lit ou y écrit ;
- le panneau « Agents IA » de la barre latérale montre ce qu'il fait ;
- les étapes cochées apparaissent dans la note, et son statut passe d'*actif* à *terminé* ;
- la note est marquée comme non lue chaque fois que l'agent y a écrit.

## Pour aller plus loin

- Un plan par tâche : un plan court est relu, un plan long est survolé.
- Un plan qui a beaucoup changé mérite une seconde relecture avant le début du travail.
- Vous pouvez supprimer cette note : le modèle « Plan d'implémentation » reste dans **Réglages › Modèles**.
`,
        },
      ],
    },
  },
}
