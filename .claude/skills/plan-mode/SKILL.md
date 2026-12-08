---
name: plan-mode
description: Structured research -> plan -> annotate -> implement workflow. Use whenever the user wants a feature, bug fix or refactor with a reviewed plan before implementation, or says "plan mode", "write a plan", "plan before coding", "don't implement yet", "research and plan". Use before writing code for any task that touches more than one file or requires understanding existing architecture.
---

# Plan Mode

A disciplined research -> plan -> annotate -> implement pipeline.
**Never write code until the user has reviewed and approved a written plan.** In Calepin Notes this matches SPEC §2 and §14: propose the plan, wait for approval, ask instead of guessing.

## Phase 1 - Research

Read the relevant part of the codebase **deeply** ("in great detail", "its intricacies") and write the findings to `research.md`, never only a chat summary. `research.md` is the review surface: wrong research -> wrong plan -> wrong implementation.

## Phase 2 - Planning

Once research is validated, write a detailed `plan.md` based on the actual source files:

- the approach and why;
- code snippets showing the actual changes;
- file paths that will be modified;
- considerations and trade-offs;
- the SPEC.md sections covered.

A reference implementation pasted by the user is a valid input. End with: **don't implement yet**.

## Phase 3 - Annotation cycle (repeat 1-6x)

The user annotates `plan.md` inline (domain knowledge, corrected assumptions, rejected approaches, constraints, redirected sections). Address every note, update the document, and **do not implement yet**. This guard is non-negotiable. Repeat until the plan reflects the user's intent.

## Phase 4 - Todo list

Append a granular todo list (all phases and tasks) to `plan.md`. Don't implement yet.

## Phase 5 - Implementation

When the plan is approved: implement everything in the plan, mark each task completed in `plan.md` as you go, do not stop mid-flow for confirmation, add no unnecessary comments or JSDoc, no `any`, and run typecheck continuously. Implementation should be boring: every decision was made before.

## During implementation

- Corrections from the user become terse ("you didn't implement X", "move this to the store"); apply them exactly.
- Visual issues: compare against the screenshot or the existing screen referenced.
- When things go wrong: don't patch, revert and re-scope.
- The user keeps control through `plan.md`: cherry-picked proposals, trimmed scope, protected interfaces, overridden technical choices.

```
Research (research.md) -> Plan (plan.md) -> Annotate -> [repeat] -> Todo list -> Implement
```
