# One place for the context of your projects

Your AI agents write plans, decisions and research. Kept in `ai-plan.md` or `todo.md` files, they stay in one repository and get lost from one session to the next. Kept in Calepin Notes (SPEC §8.7, §10), they are in the same place for all your agents and all your projects: what an agent writes in one repository is there for the next one, in another.

The French version of this page is `docs/agent-context.fr.md`. Both are shown in the app, on the **Help** page, in the language of the interface.

## The convention: one notebook per project, one tag per kind of note

- **One notebook per project.** The agent searches it before starting and writes what it learns there. The `search_notes` tool can be limited to a notebook, by its name.
- **One tag per kind of note**: `plan`, `decision`, `research`, `handoff`, `context`. The agent then finds "the decisions of the project" in one call.
- **The status** says where the work stands: *active* while it is being done, *completed* at the end, *on hold* when the agent has a question.

Nothing is enforced: it is a way of filing, which you can adapt.

## 1. Create the notebook of the project

Create a notebook named after the project in the sidebar. The first-launch assistant does it too, with the "Project with an AI agent" structure.

Add a "Project context" note to it from the template of the same name (template gallery, **AI agents** theme): what the project is, where things are, the conventions, what must not be touched. It is the first note an agent reads.

## 2. Give the rule to your agents

Open **Settings › AI and agents**, section "Project context for your agents", choose the notebook and the language, then copy the rule into the instructions file of the repository (`CLAUDE.md`, `AGENTS.md`…). It looks like this:

```
## Project notes in Calepin Notes

Plans, decisions, research and handoffs of this project are kept in Calepin Notes…

- Notebook of this project: "My website", id `0190a4b2-…`. …
```

The rule is offered in English or in French, as you choose. It gives the id of the notebook: it stays right when you rename the notebook, or when two notebooks share a name. It holds no token: it is safe to commit. Each repository has its own, with its notebook; one notebook can serve several repositories of the same project. The notebook and the language chosen are remembered on this device.

## 3. Let the agents write in the notebook

The templates of the gallery, **AI agents** theme, each carry an `<!-- agent: … -->` block telling the agent how to fill the note:

| Template | When |
|---|---|
| Project context | once per project, kept up to date |
| Implementation plan | before a piece of work, reviewed by you |
| Research notes | after an exploration: what was read, what is established, what stays uncertain |
| Session handoff | at the end of a session: done, in progress, next step |
| Task for an agent | when you write the brief yourself |

Add the ones you use to your templates: an agent only sees your templates, through `list_templates`.

## 4. Pick up in another repository, with another agent

In another repository, or with another agent connected to the same account, the request is the same:

> Search the "My website" notebook for the decisions and the last handoff, then carry on from there.

You follow what the agents read and write in the "AI agents" panel of the sidebar; the notes an agent wrote are marked as unread.

## Tips

- One note per subject: one decision per note, one piece of research per question.
- Review what the agents write: a wrong note misleads every agent after it.
- A read-only token is enough for an agent that only needs to read the context.
- Do not put a password or a key in a note read by agents.
