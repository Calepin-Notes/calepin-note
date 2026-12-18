import type { CatalogTemplate } from './catalog'

/** English copy of the template gallery (see `catalog.ts`). */
export const catalogEn: readonly CatalogTemplate[] = [
  {
    key: 'decision-record',
    theme: 'work',
    title: 'Decision record (ADR)',
    description: 'One decision, its context and the options set aside.',
    body: `---
title: "Decision {{date:YYYY-MM-DD}}: "
tags: [decision]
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
  {
    key: 'bug-report',
    theme: 'dev',
    title: 'Bug report',
    description: 'What happens, what should happen and the steps to reproduce.',
    body: `---
title: "Bug: "
tags: [bug]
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
    theme: 'dev',
    title: 'Feature spec',
    description: 'Problem, proposal, out of scope and acceptance criteria.',
    body: `---
title: "Feature: "
tags: [feature]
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
    key: 'agent-task',
    theme: 'dev',
    title: 'Task for an agent',
    description: 'The brief of a task handed to an agent, with its report.',
    body: `---
title: "Task: "
tags: [agent, brief]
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
    key: 'implementation-plan',
    theme: 'dev',
    title: 'Implementation plan',
    description: 'Requirements, current state and phases, reviewed before coding.',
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
  {
    key: 'daily-report',
    theme: 'personal',
    title: 'Daily report',
    description: 'What got done, what is blocked and what comes next.',
    body: `---
title: "{{date:YYYY-MM-DD}} Daily report"
tags: [journal]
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
  {
    key: 'reading-note',
    theme: 'learning',
    title: 'Reading note',
    description: 'Source, key ideas, quotes and what you take from it.',
    body: `---
title: "Reading: "
tags: [reading]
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
    theme: 'learning',
    title: 'Concept note',
    description: 'A concept explained simply, with an example.',
    body: `---
title: "Concept: "
tags: [concept, to review]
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
  {
    key: 'page-spec',
    theme: 'writing',
    title: 'Page spec',
    description: 'Purpose, sections and copy of a page to build.',
    body: `---
title: "Page: "
tags: [brief]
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
]
