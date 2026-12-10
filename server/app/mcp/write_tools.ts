import * as z from 'zod/v4'
import type { McpServer } from '@modelcontextprotocol/server'
import { entityFieldLimits } from '@calepin/shared'
import { noteWriteView, notebookView, tagView } from '#helpers/agent_views'
import {
  color,
  entityId,
  name,
  noteBody,
  noteTitle,
  notebookReference,
  status,
  tagNames,
} from '#mcp/schemas'
import { registerAttachmentWriteTools } from '#mcp/attachment_tools'
import type { ToolContext } from '#mcp/read_tools'

const additive = { readOnlyHint: false, destructiveHint: false, idempotentHint: false }
const overwriting = { readOnlyHint: false, destructiveHint: true, idempotentHint: false }

/**
 * Notebook and tag tools of `read_write` tokens (SPEC §10).
 */
function registerLibraryTools(server: McpServer, context: ToolContext): void {
  const { caller, runner, library } = context

  server.registerTool(
    'create_notebook',
    {
      title: 'Create a notebook',
      description: 'Creates a notebook, at the top level or inside a parent notebook.',
      inputSchema: z.object({
        name: name(entityFieldLimits.notebookName),
        parent: notebookReference.optional().describe('Parent notebook id or name'),
      }),
      annotations: additive,
    },
    (input) =>
      runner.run(
        caller,
        { tool: 'create_notebook', action: 'write', writes: true },
        async (trx) => {
          const notebook = await library.createNotebook(trx, caller, input)
          return { data: notebookView(notebook), noteId: null }
        }
      )
  )

  server.registerTool(
    'rename_notebook',
    {
      title: 'Rename a notebook',
      description: 'Renames a notebook.',
      inputSchema: z.object({
        id: entityId('notebook'),
        name: name(entityFieldLimits.notebookName),
      }),
      annotations: { ...overwriting, idempotentHint: true },
    },
    (input) =>
      runner.run(
        caller,
        { tool: 'rename_notebook', action: 'write', writes: true },
        async (trx) => {
          const notebook = await library.renameNotebook(trx, caller, input)
          return { data: notebookView(notebook), noteId: null }
        }
      )
  )

  server.registerTool(
    'create_tag',
    {
      title: 'Create a tag',
      description: 'Creates a tag. Names are unique, ignoring case.',
      inputSchema: z.object({ name: name(entityFieldLimits.tagName), color: color.optional() }),
      annotations: additive,
    },
    (input) =>
      runner.run(caller, { tool: 'create_tag', action: 'write', writes: true }, async (trx) => {
        const tag = await library.createTag(trx, caller, input)
        return { data: tagView(tag), noteId: null }
      })
  )
}

/**
 * Note tools of `read_write` tokens (SPEC §10). No tool deletes a note for
 * good: `trash_note` moves it to the trash.
 */
function registerNoteTools(server: McpServer, context: ToolContext): void {
  const { caller, runner, notes } = context
  const write = (tool: string) => ({ tool, action: 'write' as const, writes: true })

  server.registerTool(
    'create_note',
    {
      title: 'Create a note',
      description:
        'Creates a note. Without a notebook it goes to the default notebook. With a template id (list_templates), the template fills whatever the call leaves out.',
      inputSchema: z.object({
        title: noteTitle.optional(),
        body: noteBody.optional(),
        notebook: notebookReference.optional(),
        tags: tagNames.optional(),
        status: status.optional(),
        template: entityId('template').optional(),
      }),
      annotations: additive,
    },
    (input) =>
      runner.run(caller, write('create_note'), async (trx) => {
        const note = await notes.create(trx, caller, input)
        return { data: noteWriteView(note), noteId: note.id }
      })
  )

  server.registerTool(
    'update_note',
    {
      title: 'Update a note',
      description:
        'Changes a note. base_revision is the revision you read (read_note): if the note changed since, nothing is written and the current version comes back. base_revision covers the title, body and status only: tags replaces all the tags as they are when your call runs (last write wins).',
      inputSchema: z.object({
        id: entityId('note'),
        base_revision: z.number().int().min(1),
        title: noteTitle.optional(),
        body: noteBody.optional(),
        status: status.optional(),
        tags: tagNames.optional(),
      }),
      annotations: overwriting,
    },
    (input) =>
      runner.run(caller, write('update_note'), async (trx) => {
        const { note, changed } = await notes.update(trx, caller, input)
        return { data: noteWriteView(note), noteId: note.id, wrote: changed }
      })
  )

  server.registerTool(
    'append_to_note',
    {
      title: 'Append to a note',
      description:
        'Adds text at the end of a note, on a new line. Refused when the note would grow past its size limit.',
      inputSchema: z.object({ id: entityId('note'), text: noteBody }),
      annotations: additive,
    },
    (input) =>
      runner.run(caller, write('append_to_note'), async (trx) => {
        const note = await notes.append(trx, caller, input)
        return { data: noteWriteView(note), noteId: note.id }
      })
  )

  server.registerTool(
    'set_status',
    {
      title: 'Set the status of a note',
      description: 'Sets the status of a note.',
      inputSchema: z.object({ id: entityId('note'), status }),
      annotations: { ...overwriting, idempotentHint: true },
    },
    (input) =>
      runner.run(caller, write('set_status'), async (trx) => {
        const { note, changed } = await notes.setStatus(trx, caller, input)
        return { data: noteWriteView(note), noteId: note.id, wrote: changed }
      })
  )

  server.registerTool(
    'trash_note',
    {
      title: 'Move a note to the trash',
      description: 'Moves a note to the trash, where the user can restore it.',
      inputSchema: z.object({ id: entityId('note') }),
      annotations: { ...overwriting, idempotentHint: true },
    },
    ({ id }) =>
      runner.run(caller, { tool: 'trash_note', action: 'trash', writes: true }, async (trx) => {
        const { note, changed } = await notes.trash(trx, caller, id)
        return { data: noteWriteView(note), noteId: note.id, wrote: changed }
      })
  )
}

export function registerWriteTools(server: McpServer, context: ToolContext): void {
  registerLibraryTools(server, context)
  registerNoteTools(server, context)
  registerAttachmentWriteTools(server, context)
}
