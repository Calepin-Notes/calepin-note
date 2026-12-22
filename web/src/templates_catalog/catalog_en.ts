import type { CatalogTemplate } from './catalog'

/** English copy of the template gallery (see `catalog.ts`). */
export const catalogEn: readonly CatalogTemplate[] = [
  {
    key: 'meeting-notes',
    theme: 'work',
    title: 'Meeting notes',
    description: 'Attendees, agenda, decisions and follow-up actions.',
    body: `---
title: "Meeting {{date:YYYY-MM-DD}}: "
tags: [meeting]
---

<!-- agent: write the decisions down as they were made, without rewording
them. Every action has an owner and, when one was given, a due date. -->
# {{title}}

- Date: {{date}}
- Attendees:

## Agenda

1. 

## Notes

## Decisions

- 

## Actions

- [ ] Who: what, by when
`,
  },
  {
    key: 'one-on-one',
    theme: 'work',
    title: 'One-on-one',
    description: 'The regular catch-up between two people: news, topics, feedback and next steps.',
    body: `---
title: "One-on-one {{date:YYYY-MM-DD}}"
tags: [one-on-one]
---

<!-- agent: bring the next steps left open at the previous one-on-one to the
top of the topics. Keep each person's topics apart. -->
# {{title}}

## News

## Their topics

- 

## My topics

- 

## Feedback

## Next steps

- [ ] 
`,
  },
  {
    key: 'retrospective',
    theme: 'work',
    title: 'Retrospective',
    description: 'What worked, what got stuck and what the team changes.',
    body: `---
title: "Retro {{date:YYYY-MM-DD}}"
tags: [retro]
---

<!-- agent: group similar remarks without dropping any. Three changes at most,
each with an owner. -->
# {{title}}

## Follow-up from the last retro

- 

## What went well

- 

## What got stuck

- 

## What we try next time

- [ ] 
`,
  },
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
    key: 'quarterly-goals',
    theme: 'work',
    title: 'Quarterly goals (OKR)',
    description: 'A few objectives, their measurable key results and where you stand.',
    body: `---
title: "OKR: "
tags: [goals]
status: active
---

<!-- agent: an objective says where to go, a key result can be measured.
Update the Current column without touching the targets. -->
# {{title}}

Written on {{date}}.

## Objective 1

| Key result | Start | Target | Current |
| --- | --- | --- | --- |
|  |  |  |  |

## Objective 2

| Key result | Start | Target | Current |
| --- | --- | --- | --- |
|  |  |  |  |

## Check-ins

- 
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
    key: 'code-review',
    theme: 'dev',
    title: 'Code review',
    description: 'What the change does, what to fix and the suggestions.',
    body: `---
title: "Review: "
tags: [code review]
status: active
---

<!-- agent: name the file and the line for every remark. Keep what blocks the
merge apart from what is a preference. -->
# {{title}}

- Link:
- Author:
- Reviewed on: {{date}}

## What the change does

## To fix before merging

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
    title: 'Task for an agent',
    description: 'The brief of a task handed to an agent, with its report.',
    body: `---
title: "Task: "
tags: [agent]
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
    theme: 'agents',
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
    key: 'project-context',
    theme: 'agents',
    title: 'Project context',
    description: 'What a project is, where things are and its conventions: the first note an agent reads.',
    body: `---
title: "Context: "
tags: [context]
---

<!-- agent: this note is the context of a project, read before any task. Keep
it short and factual. Write only what you checked yourself (name the files or
the notes), update a line that is no longer true instead of adding one, and
never write a password or a key here. -->
# {{title}}

Updated on {{date}}.

## What it is

## Where things are

- 

## Conventions

- 

## Do not touch

- 

## Open questions

- 
`,
  },
  {
    key: 'research-notes',
    theme: 'agents',
    title: 'Research notes',
    description: 'What was read, what is established and what stays uncertain, on one question.',
    body: `---
title: "Research: "
tags: [research]
---

<!-- agent: one question per note. List what you actually read under
"Sources" (files, notes, pages, with their address), keep facts apart from
your own conclusions, and say plainly what you could not check. Do not invent
figures or quotations. -->
# {{title}}

Written on {{date}}.

## Question

## Sources

- 

## What is established

- 

## What stays uncertain

- 

## Conclusion
`,
  },
  {
    key: 'session-handoff',
    theme: 'agents',
    title: 'Session handoff',
    description: 'Where the work stands at the end of a session, for whoever picks it up.',
    body: `---
title: "Handoff {{date:YYYY-MM-DD}}: "
tags: [handoff]
status: active
---

<!-- agent: write this note at the end of a session, for the agent or the
person who picks the work up without your memory of it. Say what is done and
checked, what is started but not finished, and the very next step. Name the
files, branches and notes involved. Whoever picks the work up sets the status
to completed. -->
# {{title}}

## Done

- 

## In progress

- 

## Next step

## To know before starting

- 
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
    key: 'weekly-review',
    theme: 'personal',
    title: 'Weekly review',
    description: 'What happened, what you take from it and the week ahead.',
    body: `---
title: "Weekly review {{date:YYYY-MM-DD}}"
tags: [review]
---

<!-- agent: draw on the week's daily reports when there are some: sum up, do
not copy. -->
# {{title}}

## What happened

- 

## What went well

- 

## What weighed on me

- 

## For next week

- [ ] 
`,
  },
  {
    key: 'monthly-review',
    theme: 'personal',
    title: 'Monthly review',
    description: 'The month in a few lines: highlights, numbers and the plan for next month.',
    body: `---
title: "Review {{date:MMMM YYYY}}"
tags: [review]
---

<!-- agent: draw on the month's weekly reviews. Keep the numbers the user
gives, do not work out others. -->
# {{title}}

## Highlights

- 

## What did not move

- 

## In numbers

- 

## Plan for next month

- [ ] 
`,
  },
  {
    key: 'personal-goal',
    theme: 'personal',
    title: 'Personal goal',
    description: 'What you want to reach, why, and the first steps.',
    body: `---
title: "Goal: "
tags: [goals]
status: active
---

<!-- agent: help make the goal concrete and dated, without judging it. Suggest
small first steps. -->
# {{title}}

## What I want

## Why it matters

## How I will know I got there

## First steps

- [ ] 

## Check-ins

- 
`,
  },
  {
    key: 'lecture-notes',
    theme: 'learning',
    title: 'Lecture notes',
    description: 'The lecture as structured notes, with the questions to ask.',
    body: `---
title: "Lecture {{date:YYYY-MM-DD}}: "
tags: [class]
---

<!-- agent: keep the order of the lecture. Copy definitions word for word when
they were dictated, and flag what is uncertain. -->
# {{title}}

- Subject:
- Teacher:

## Outline

1. 

## Notes

## Definitions

- **Term**: 

## Questions to ask

- 

## To review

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
    key: 'revision-sheet',
    theme: 'learning',
    title: 'Study sheet',
    description: 'The core of a chapter on one page, with questions to test yourself.',
    body: `---
title: "Study: "
tags: [revision]
---

<!-- agent: fit on one page. Write the questions so they can be answered
without the course, and keep the answers apart. -->
# {{title}}

## Key points

- 

## Formulas and definitions

## Common mistakes

- 

## Questions to test yourself

1. 

## Answers

1. 
`,
  },
  {
    key: 'blog-post',
    theme: 'writing',
    title: 'Blog post',
    description: 'A post from title to conclusion: idea, outline, draft and proofreading.',
    body: `---
title: "Post: "
tags: [post]
status: active
---

<!-- agent: write in the user's voice, from their notes. Make up no numbers,
quotes or sources. -->
# {{title}}

- Audience:
- Idea in one sentence:

## Outline

1. 

## Draft

## Before publishing

- [ ] Title and intro proofread
- [ ] Links checked
- [ ] Images with alt text
`,
  },
  {
    key: 'newsletter-issue',
    theme: 'writing',
    title: 'Newsletter issue',
    description: 'The topic of the issue, the links to share and the call to action.',
    body: `---
title: "Newsletter {{date:MMMM YYYY}}"
tags: [newsletter]
status: active
---

<!-- agent: one main topic only. For each link, one sentence saying why to
read it. -->
# {{title}}

## Subject line

## Introduction

## Main topic

## Links to share

- [Title](https://): why read it

## Call to action

## Before sending

- [ ] Test e-mail proofread
- [ ] Links checked
`,
  },
  {
    key: 'content-brief',
    theme: 'writing',
    title: 'Content brief',
    description: 'Who for, why and in what form: enough to write without back-and-forth.',
    body: `---
title: "Brief: "
tags: [brief]
---

<!-- agent: fill it in from the request. What is missing becomes an open
question, never an assumption. -->
# {{title}}

- Format:
- Length:
- Due:

## Audience

## Goal

## Key message

## Points to cover

- 

## Sources

- 

## Tone and constraints

## Open questions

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
  {
    key: 'recipe',
    theme: 'life',
    title: 'Recipe',
    description: 'Ingredients, steps and your tweaks for next time.',
    body: `---
title: "Recipe: "
tags: [recipe]
---

<!-- agent: keep the quantities and units of the source. One action per step.
-->
# {{title}}

- Serves:
- Preparation:
- Cooking:

## Ingredients

- 

## Steps

1. 

## My tweaks

- 
`,
  },
  {
    key: 'trip-plan',
    theme: 'life',
    title: 'Trip plan',
    description: 'Dates, travel, accommodation, schedule and packing list.',
    body: `---
title: "Trip: "
tags: [trip]
status: active
---

<!-- agent: gather the bookings in the travel table. Never write down a card
number or a password. -->
# {{title}}

- Dates:
- Travellers:

## Travel

| When | From | To | Booking |
| --- | --- | --- | --- |
|  |  |  |  |

## Accommodation

## Schedule

- 

## To pack

- [ ] ID
- [ ] Chargers

## Budget
`,
  },
  {
    key: 'home-project',
    theme: 'life',
    title: 'Home project',
    description: 'Renovation or furnishing: measurements, purchases, quotes and steps.',
    body: `---
title: "Project: "
tags: [home]
status: active
---

<!-- agent: keep measurements with their unit. Compare quotes line by line.
-->
# {{title}}

## What we want to do

## Measurements

- 

## Purchases

| Item | Where | Price | Bought |
| --- | --- | --- | --- |
|  |  |  |  |

## Quotes

- 

## Steps

- [ ] 
`,
  },
  {
    key: 'workout-log',
    theme: 'life',
    title: 'Workout log',
    description: 'Exercises, sets and how it felt, session after session.',
    body: `---
title: "Workout {{date:YYYY-MM-DD}}"
tags: [workout]
---

<!-- agent: compare with earlier sessions when there are some. No medical
advice. -->
# {{title}}

- Duration:
- Energy (1 to 5):

## Exercises

| Exercise | Sets | Reps | Load |
| --- | --- | --- | --- |
|  |  |  |  |

## How it felt

## Next time

- 
`,
  },
  {
    key: 'client-sheet',
    theme: 'business',
    title: 'Client sheet',
    description: 'Contacts, context, projects and the history of exchanges.',
    body: `---
title: "Client: "
tags: [client]
---

<!-- agent: add each exchange, dated, to History. Never copy bank details. -->
# {{title}}

## Contacts

| Name | Role | E-mail | Phone |
| --- | --- | --- | --- |
|  |  |  |  |

## Context

## Projects

- 

## Terms

- Rate:
- Payment:

## History

- {{date}}: 
`,
  },
  {
    key: 'mission-brief',
    theme: 'business',
    title: 'Mission brief and quote',
    description: "The client's need, the scope and the lines of the quote.",
    body: `---
title: "Mission: "
tags: [mission]
status: active
---

<!-- agent: restate the need in the client's words. Anything not listed under
Included is outside the quote. -->
# {{title}}

- Client:
- Request received on: {{date}}

## Need

## Scope

### Included

- 

### Not included

- 

## Deliverables and schedule

| Deliverable | Due |
| --- | --- |
|  |  |

## Quote

| Item | Days | Price |
| --- | --- | --- |
|  |  |  |

## Questions for the client

- 
`,
  },
  {
    key: 'prospect-follow-up',
    theme: 'business',
    title: 'Prospect follow-up',
    description: 'Where the relationship stands, the next follow-up and what was said.',
    body: `---
title: "Prospect: "
tags: [prospect]
status: active
---

<!-- agent: add each exchange, dated, to Exchanges and update the next
follow-up. Set the status to completed when the deal is signed, to dropped
when it is given up. -->
# {{title}}

- Company:
- Contact:
- Source:
- Next follow-up:

## Likely need

## Exchanges

- {{date}}: 

## Next step

- [ ] 
`,
  },
  {
    key: 'sales-call',
    theme: 'business',
    title: 'Sales call',
    description: "The prospect's needs, their objections and the agreed next step.",
    body: `---
title: "Call {{date:YYYY-MM-DD}}: "
tags: [prospect]
---

<!-- agent: write the needs and objections in the prospect's own words. Write
no next step that was not agreed during the call. -->
# {{title}}

- With:
- Duration:

## Current situation

## Needs

- 

## Budget and timing

## Objections

- 

## Agreed next step

- [ ] 
`,
  },
]
