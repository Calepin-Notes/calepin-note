import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import { createMcpHandler, McpServer, type AuthInfo } from '@modelcontextprotocol/server'
import { brand } from '@calepin/shared'
import ToolRunner from '#mcp/tool_runner'
import { registerReadTools, type ToolContext } from '#mcp/read_tools'
import { registerWriteTools } from '#mcp/write_tools'
import AgentNoteService from '#services/agent_note_service'
import AgentAttachmentService from '#services/agent_attachment_service'
import AgentLibraryService from '#services/agent_library_service'
import NoteSearchService from '#services/note_search_service'
import PlanService from '#services/plan_service'
import type { AgentCaller } from '#types/agents'

/** Key of the caller in `AuthInfo.extra`, set by `McpAuthMiddleware`. */
export const callerKey = 'caller'

const instructions = [
  `${brand.name} holds the user's Markdown notes, organized in notebooks and tags.`,
  'Ids are UUIDs: find them with search_notes, list_notebooks, list_tags or list_templates.',
  'Notes carry image attachments: list_attachments and read_attachment see them, add_attachment adds one.',
  'Before update_note, call read_note and pass its revision as base_revision.',
  'Agents never delete notes: trash_note moves a note to the trash.',
  'A project usually has its own notebook: before starting a task there, search that notebook for the plans, decisions and research already written, and write yours in it rather than in files.',
].join(' ')

function callerOf(authInfo: AuthInfo | undefined): AgentCaller {
  const caller = authInfo?.extra?.[callerKey] as AgentCaller | undefined
  if (!caller) {
    // The route always runs McpAuthMiddleware first: this is a wiring bug.
    throw new Error('MCP request without an authenticated caller')
  }
  return caller
}

/**
 * Builds the MCP server of one request (stateless, SPEC §10): read tools
 * for every token, write tools for `read_write` tokens only.
 */
async function buildServer(caller: AgentCaller): Promise<McpServer> {
  const plans = await app.container.make(PlanService)
  const context: ToolContext = {
    caller,
    runner: await app.container.make(ToolRunner),
    notes: await app.container.make(AgentNoteService),
    library: await app.container.make(AgentLibraryService),
    attachments: await app.container.make(AgentAttachmentService),
    search: await app.container.make(NoteSearchService),
    maxAttachmentBytes: plans.maxAttachmentBytes(caller.user),
  }
  const server = new McpServer({ name: brand.slug, version: '1.0.0' }, { instructions })
  registerReadTools(server, context)
  if (caller.canWrite) {
    registerWriteTools(server, context)
  }
  return server
}

/**
 * The Streamable HTTP handler behind `/mcp`. Answers are plain JSON: no
 * tool emits progress, so nothing upgrades to a stream. The body was
 * already parsed and bounded by the AdonisJS body parser; the same bound
 * applies if the SDK reads it.
 */
export const mcpHandler = createMcpHandler(({ authInfo }) => buildServer(callerOf(authInfo)), {
  maxRequestBodySize: 20 * 1024 * 1024,
  onerror: (error) => logger.warn({ err: error.message }, 'MCP request rejected'),
})
