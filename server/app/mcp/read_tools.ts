import * as z from 'zod/v4'
import type { McpServer } from '@modelcontextprotocol/server'
import type ToolRunner from '#mcp/tool_runner'
import type AgentNoteService from '#services/agent_note_service'
import type AgentLibraryService from '#services/agent_library_service'
import type AgentAttachmentService from '#services/agent_attachment_service'
import type NoteSearchService from '#services/note_search_service'
import { noteHitView, notebookView, tagView, templateView } from '#helpers/agent_views'
import { registerAttachmentReadTools } from '#mcp/attachment_tools'
import { entityId, name, notebookReference, searchLimit, status } from '#mcp/schemas'
import type { AgentCaller } from '#types/agents'

/** What the tools of one request work with. */
export interface ToolContext {
  caller: AgentCaller
  runner: ToolRunner
  notes: AgentNoteService
  library: AgentLibraryService
  attachments: AgentAttachmentService
  search: NoteSearchService
  /** Largest image the plan of the caller accepts, in bytes. */
  maxAttachmentBytes: number
}

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true }

/**
 * Tools every token sees (SPEC §10).
 */
export function registerReadTools(server: McpServer, context: ToolContext): void {
  const { caller, runner } = context
  registerAttachmentReadTools(server, context)

  server.registerTool(
    'search_notes',
    {
      title: 'Search notes',
      description:
        'Full-text search in note titles and bodies (accents ignored; quotes for a phrase, - to exclude a word, or). Trashed notes are left out. Returns excerpts: call read_note for a whole note.',
      inputSchema: z.object({
        query: name(500).describe('Words to look for'),
        tag: name(100).optional().describe('Only notes with this tag (id or name)'),
        notebook: notebookReference.optional(),
        status: status.optional(),
        limit: searchLimit.optional().describe('Most results returned (default 20)'),
      }),
      annotations: readOnly,
    },
    (input) =>
      runner.run(caller, { tool: 'search_notes', action: 'read', writes: false }, async (trx) => {
        const found = await context.search.search(trx, caller.user.id, input)
        const tags = await context.notes.tagNames(
          trx,
          caller.user.id,
          found.map((note) => note.id)
        )
        return {
          data: { notes: found.map((note) => noteHitView(note, tags.get(note.id) ?? [])) },
          noteId: null,
        }
      })
  )

  server.registerTool(
    'read_note',
    {
      title: 'Read a note',
      description:
        'A whole note: Markdown body, notebook, tags, status and revision (pass the revision as base_revision to update_note).',
      inputSchema: z.object({ id: entityId('note') }),
      annotations: readOnly,
    },
    ({ id }) =>
      runner.run(caller, { tool: 'read_note', action: 'read', writes: false }, async (trx) => {
        const note = await context.notes.find(trx, caller.user.id, id)
        return { data: await context.notes.view(trx, caller.user.id, note), noteId: note.id }
      })
  )

  server.registerTool(
    'list_notebooks',
    {
      title: 'List notebooks',
      description: 'Every notebook, with its parent for nested ones.',
      annotations: readOnly,
    },
    () =>
      runner.run(caller, { tool: 'list_notebooks', action: 'read', writes: false }, async (trx) => {
        const notebooks = await context.library.notebooks(trx, caller.user.id)
        return { data: { notebooks: notebooks.map(notebookView) }, noteId: null }
      })
  )

  server.registerTool(
    'list_tags',
    { title: 'List tags', description: 'Every tag.', annotations: readOnly },
    () =>
      runner.run(caller, { tool: 'list_tags', action: 'read', writes: false }, async (trx) => {
        const tags = await context.library.tags(trx, caller.user.id)
        return { data: { tags: tags.map(tagView) }, noteId: null }
      })
  )

  server.registerTool(
    'list_templates',
    {
      title: 'List note templates',
      description:
        'Note templates, with the instructions written for agents in each. Pass a template id to create_note to start a note from it.',
      annotations: readOnly,
    },
    () =>
      runner.run(caller, { tool: 'list_templates', action: 'read', writes: false }, async (trx) => {
        const templates = await context.library.templates(trx, caller.user.id)
        return { data: { templates: templates.map(templateView) }, noteId: null }
      })
  )
}
