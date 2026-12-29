import type { StarterContent } from './starter_content'

/** Starter content in French (see `starter_content.ts`). All text is ours. */
export const starterContentFr: StarterContent = {
  defaultProjectName: 'Mon site web',
  agentTokenName: 'Mon premier agent',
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
        { key: 'bug-report', notebook: 'product/bugs' },
        { key: 'feature-spec', notebook: 'product/features' },
        { key: 'decision-record', notebook: 'product/decisions' },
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
        { key: 'reading-note', notebook: 'research' },
        { key: 'concept-note', notebook: 'learning' },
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
      templates: [{ key: 'daily-report', notebook: 'journal/year-%YEAR%' }],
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
        { key: 'agent-task', notebook: 'project-%PROJECT%' },
        { key: 'page-spec', notebook: 'project-%PROJECT%/pages' },
      ],
      notes: [],
    },
    'agent-planning': {
      id: 'agent-planning',
      notebooks: [],
      tags: [{ key: 'plan', name: 'plan', color: 'mint' }],
      templates: [{ key: 'implementation-plan', notebook: null }],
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
