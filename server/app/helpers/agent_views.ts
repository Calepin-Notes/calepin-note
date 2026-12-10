import type Attachment from '#models/attachment'
import type Note from '#models/note'
import type Notebook from '#models/notebook'
import type Tag from '#models/tag'
import type Template from '#models/template'
import { templateAgentInstructions } from '@calepin/shared'
import { toIsoDateTime } from '#helpers/iso_date_time'
import { noteExcerpt } from '#helpers/agent_notes'
import type { AgentNoteHit } from '#types/agents'

/**
 * Shapes the MCP tools return to agents. Never the owner nor any field
 * the agent has no use for.
 */

/** Characters of a body shown in a search result. */
export const excerptLength = 200

export function notebookView(notebook: Notebook) {
  return {
    id: notebook.id,
    name: notebook.name,
    parent_id: notebook.parentId,
    is_default: notebook.isDefault,
  }
}

export function tagView(tag: Tag) {
  return { id: tag.id, name: tag.name, color: tag.color }
}

/** A template with the instructions written for agents in it. */
export function templateView(template: Template) {
  return {
    id: template.id,
    title: template.title,
    agent_instructions: templateAgentInstructions(template.body),
  }
}

export function noteHitView(note: Note, tags: readonly string[]): AgentNoteHit {
  return {
    id: note.id,
    title: note.title,
    excerpt: noteExcerpt(note.body, excerptLength),
    status: note.status,
    notebook_id: note.notebookId,
    tags: [...tags],
    revision: note.revision,
    updated_at: toIsoDateTime(note.updatedAt),
  }
}

/** Short answer of a note write: enough to chain another call. */
export function noteWriteView(note: Note) {
  return {
    id: note.id,
    title: note.title,
    status: note.status,
    notebook_id: note.notebookId,
    revision: note.revision,
    trashed: note.trashedAt !== null,
  }
}

/** Attachment metadata; never the storage path. */
export function attachmentView(attachment: Attachment) {
  return {
    id: attachment.id,
    note_id: attachment.noteId,
    filename: attachment.filename,
    mime_type: attachment.mimeType,
    size_bytes: attachment.sizeBytes,
    sha256: attachment.sha256,
  }
}
