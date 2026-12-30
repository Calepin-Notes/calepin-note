# Plan with your agent

One concrete way of working with an AI agent in Calepin Notes (SPEC §8.7, §8.9): you plan a task with it **in a note**, then it works **from that note**. The note is the shared place: both of you read it and write in it, and you see what the agent does.

The French version of this page is `docs/plan-with-your-agent.fr.md`. Both are shown in the app, on the **Help** page, in the language of the interface.

## Connect your agent

Calepin Notes has an MCP (Model Context Protocol) server: an AI agent holding an access token can search, read, create and edit your notes. Without a token, no agent reaches anything.

1. Open **Settings › AI agents** and create a token. The first-launch assistant does it too, in its "Connect your AI agent" step.
2. Copy the command shown and run it in a terminal. For Claude Code, it looks like this:

   ```
   claude mcp add --transport http calepin-notes https://your-server/mcp --header "Authorization: Bearer cpn_…"
   ```

3. Start your agent. At its first call, it shows as connected.

The secret of a token is shown only once, when it is created. A token can be revoked at any time in **Settings › AI agents**; a read-only token can only search and read.

## 1. Ask for a plan, in a note

Tell your agent what you want, and ask for a plan rather than for the work itself:

> Create a note from the "Implementation plan" template for: adding a contact page to my website. Fill in the requirements, the current state and the phases. Do not change anything else yet.

The "Implementation plan" template is created by the first-launch assistant. It holds a block of instructions for agents:

```
<!-- agent: write the plan before any change… -->
```

The agent creating a note from the template receives these instructions; the note it creates does not contain them. You can edit them in **Settings › Templates**.

## 2. Review and annotate the plan

The new note appears in your list, marked as unread because an agent wrote it. Open it and make it yours:

- correct a requirement, remove a phase, reorder the steps;
- write your remarks under "Notes from the review";
- leave the status on *active* while the plan is being discussed.

Your changes and the agent's are synced like any other note. If both of you change the same passage at the same time, the agent's version does not overwrite yours: a conflict copy is kept.

## 3. Let the agent work from the note

When the plan suits you:

> Work from the note "Plan: contact page". Follow the phases in order, tick each step as you finish it, and set the status to completed at the end.

While it works, you follow it in the app:

- the note blinks in the list when the agent reads or writes it;
- the "AI agents" panel of the sidebar lists its latest actions;
- ticked steps appear in the note, and its status goes from *active* to *completed*;
- the note is marked as unread each time the agent has written in it;
- the history of the note keeps every version, with its author.

## Tips

- One plan per task: a short plan is reviewed, a long one is skimmed.
- A plan that changed a lot is worth a second review before the work starts.
- For a recurring task, create your own template with its `<!-- agent: … -->` block.
- The example note "Plan with your agent", created by the assistant, walks through these steps; you can delete it.
