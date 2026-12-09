import type Note from '#models/note'
import type User from '#models/user'
import type { AgentAction, NoteStatus } from '@calepin/shared'

/**
 * Server-side types of the AI agents domain (MCP tools, agent activity).
 * The MCP outputs are only read by agents: they stay on the server.
 */

/** The token behind an MCP request, resolved by `McpAuthMiddleware`. */
export interface AgentCaller {
  user: User
  tokenId: number
  tokenName: string
  canWrite: boolean
}

/**
 * A note after a tool asked to change it: `changed` is false when the call
 * left it as it was (same values, already in the trash): nothing was
 * written, no revision taken.
 */
export interface AgentNoteWrite {
  note: Note
  changed: boolean
}

/** One tool call as recorded in `agent_activity`. */
export interface AgentCall {
  tool: string
  action: AgentAction
  noteId: string | null
}

/** A note as the MCP tools return it. */
export interface AgentNoteView {
  id: string
  title: string
  body: string
  status: NoteStatus
  pinned: boolean
  notebook: { id: string; name: string }
  tags: string[]
  /** Pass it as `base_revision` to `update_note`. */
  revision: number
  created_at: string
  updated_at: string
  trashed_at: string | null
}

/** One result of `search_notes`. */
export interface AgentNoteHit {
  id: string
  title: string
  excerpt: string
  status: NoteStatus
  notebook_id: string
  tags: string[]
  revision: number
  updated_at: string
}

/** Filters of `search_notes` (SPEC §10). */
export interface NoteSearchInput {
  query: string
  tag?: string
  notebook?: string
  status?: NoteStatus
  limit?: number
}

export interface CreateAgentNoteInput {
  title?: string
  body?: string
  notebook?: string
  tags?: string[]
  status?: NoteStatus
  template?: string
}

export interface UpdateAgentNoteInput {
  id: string
  base_revision: number
  title?: string
  body?: string
  status?: NoteStatus
  tags?: string[]
}
