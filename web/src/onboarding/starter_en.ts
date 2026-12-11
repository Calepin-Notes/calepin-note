import type { StarterContent } from './starter_content'

/** Starter content in English (see `starter_content.ts`). All text is ours. */
export const starterContentEn: StarterContent = {
  defaultProjectName: 'My website',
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
        {
          key: 'bug-report',
          title: 'Bug report',
          body: `---
title: "Bug: "
tags: [bug]
notebook: [Product, Bugs]
status: active
---

<!-- agent: fill every section from what the user tells you. Keep the steps
numbered and minimal. Never guess the expected behaviour: ask. -->
# {{title}}

Reported on {{date}}.

## What happens

## What should happen

## Steps to reproduce

1. 

## Environment

- Version:
- Device and browser:

## Leads

- [ ] 
`,
        },
        {
          key: 'feature-spec',
          title: 'Feature spec',
          body: `---
title: "Feature: "
tags: [feature]
notebook: [Product, Features]
status: active
---

<!-- agent: write for someone who has not followed the discussion. State what
is out of scope. List open questions instead of settling them yourself. -->
# {{title}}

## Problem

Who is affected, and what are they trying to do?

## Proposal

## Out of scope

## Acceptance criteria

- [ ] 

## Open questions

- 
`,
        },
        {
          key: 'decision-record',
          title: 'Decision record (ADR)',
          body: `---
title: "Decision {{date:YYYY-MM-DD}}: "
tags: [decision]
notebook: [Product, Decisions]
status: completed
---

<!-- agent: one decision per note. Record the options that were rejected and
why; a decision is never rewritten later, a new note replaces it. -->
# {{title}}

## Context

## Decision

## Options considered

| Option | For | Against |
| --- | --- | --- |
|  |  |  |

## Consequences
`,
        },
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
        {
          key: 'reading-note',
          title: 'Reading note',
          body: `---
title: "Reading: "
tags: [reading]
notebook: [Research]
---

<!-- agent: keep quotations exact and give their page or link. Separate what
the author says from what the user thinks of it. -->
# {{title}}

- Source:
- Author:
- Read on: {{date}}

## In three sentences

## Key ideas

- 

## Quotations

> 

## What I take from it
`,
        },
        {
          key: 'concept-note',
          title: 'Concept note',
          body: `---
title: "Concept: "
tags: [concept, to review]
notebook: [Learning]
---

<!-- agent: explain as to a newcomer, with one concrete example. Link the
related notes with [[ ]] when they exist. -->
# {{title}}

## In one sentence

## How it works

## Example

## Related notes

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
          title: 'Daily report',
          body: `---
title: "{{date:YYYY-MM-DD}} Daily report"
tags: [journal]
notebook: [Journal, "%YEAR%"]
---

<!-- agent: short bullet points, facts only. Carry over what was left in
"Next" in the previous report. -->
# {{date:dddd DD MMMM YYYY}}

## Done

- 

## Blocked

- 

## Next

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
          title: 'Task for an agent',
          body: `---
title: "Task: "
tags: [agent, brief]
notebook: ["%PROJECT%"]
status: active
---

<!-- agent: this note is your brief. Read it in full before you start, work
only on what it lists, tick each step as you finish it and write what you did
under "Report". Set the status to completed at the end, or to on_hold with
your question when you are blocked. -->
# {{title}}

## Goal

## Context

Files, pages and notes to read first.

## Steps

- [ ] 

## Constraints

- 

## Report
`,
        },
        {
          key: 'page-spec',
          title: 'Page spec',
          body: `---
title: "Page: "
tags: [brief]
notebook: ["%PROJECT%", Pages]
---

<!-- agent: describe the page for the person who will build it: its purpose,
its sections from top to bottom, then the texts. Do not invent figures or
quotations. -->
# {{title}}

## Purpose

## Sections

1. 

## Texts

## To check before publishing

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
          title: 'Implementation plan',
          body: `---
title: "Plan: "
tags: [plan]
status: active
---

<!-- agent: write the plan before any change. Fill "Requirements" from the
request, "Current state" from what you actually read (name the files), then
split the work into phases small enough to be checked one by one. Stop there
and wait: the user reviews and annotates this note. When asked to work from
it, follow the phases in order, tick each step when it is done, and set the
status to completed at the end. -->
# {{title}}

Written on {{date}}.

## Requirements

- 

## Current state

## Phases

### Phase 1

- [ ] 

### Phase 2

- [ ] 

## Risks and open questions

- 

## Notes from the review
`,
        },
      ],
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
