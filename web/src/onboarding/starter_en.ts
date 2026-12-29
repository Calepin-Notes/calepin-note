import type { StarterContent } from './starter_content'

/** Starter content in English (see `starter_content.ts`). All text is ours. */
export const starterContentEn: StarterContent = {
  defaultProjectName: 'My website',
  agentTokenName: 'My first agent',
  packs: {
    product: {
      id: 'product',
      notebooks: [
        {
          key: 'product',
          name: 'Product',
          icon: 'briefcase',
          children: [
            { key: 'features', name: 'Features', icon: 'lightbulb' },
            { key: 'bugs', name: 'Bugs', icon: 'flag' },
            { key: 'decisions', name: 'Decisions', icon: 'book-open' },
            { key: 'release-notes', name: 'Release notes', icon: 'archive' },
          ],
        },
      ],
      tags: [
        { key: 'feature', name: 'feature', color: 'mint' },
        { key: 'bug', name: 'bug', color: 'rose' },
        { key: 'decision', name: 'decision', color: 'lavender' },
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
        { key: 'learning', name: 'Learning', icon: 'graduation-cap' },
        { key: 'research', name: 'Research', icon: 'book-open' },
        { key: 'tools', name: 'Tools', icon: 'code' },
      ],
      tags: [
        { key: 'reading', name: 'reading', color: 'sun' },
        { key: 'concept', name: 'concept', color: 'lavender' },
        { key: 'to-review', name: 'to review', color: 'rose' },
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
          title: 'Plan with your agent',
          notebook: null,
          tags: ['plan'],
          body: `An example of working together: you plan a task with your AI agent in a note, then the agent works from that note. The note is the shared place: both of you read it and write in it.

## Before you start

Connect your agent in **Settings › AI agents**: create a token and paste the command it gives you into your agent.

## 1. Ask for a plan, in a note

Tell your agent what you want, and ask for a plan rather than for the work itself:

> Create a note from the "Implementation plan" template for: adding a contact page to my website. Fill in the requirements, the current state and the phases. Do not change anything else yet.

The template carries instructions for the agent. They stay in the template: the note it creates does not contain them.

## 2. Review and annotate the plan

The new note appears in your list, marked as unread because an agent wrote it. Open it and make it yours:

- correct a requirement, remove a phase, reorder the steps;
- write your remarks under "Notes from the review";
- leave the status on *active* while the plan is being discussed.

## 3. Let the agent work from the note

When the plan suits you:

> Work from the note "Plan: contact page". Follow the phases in order, tick each step as you finish it, and set the status to completed at the end.

While it works you can follow it here:

- the note blinks in the list when the agent reads or writes it;
- the "AI agents" panel of the sidebar shows what it is doing;
- ticked steps appear in the note, and its status goes from *active* to *completed*;
- the note is marked as unread each time the agent has written in it.

## Going further

- Keep one plan per task: a short plan is reviewed, a long one is skimmed.
- A plan that changed a lot is worth a second review before the work starts.
- You can delete this note: the "Implementation plan" template stays in **Settings › Templates**.
`,
        },
      ],
    },
  },
}
