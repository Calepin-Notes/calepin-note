import { noteExcerpt, templateAgentInstructions } from '@calepin/shared'
import type { Attachment, Note, Notebook, Tag, Template } from '@calepin/shared'

/**
 * What the local HTTP server answers (SPEC §8.10): the shapes of the MCP
 * tools (`server/app/helpers/agent_views.ts`), never the owner nor a sync
 * field the script has no use for.
 */

/** Characters of a body shown in a search result. */
export const localExcerptLength = 200

export function notebookView(notebook: Notebook) {
  return {
    id: notebook.id,
    name: notebook.name,
    parent_id: notebook.parent_id,
    is_default: notebook.is_default,
  }
}

export function tagView(tag: Tag) {
  return { id: tag.id, name: tag.name, color: tag.color }
}

export function templateView(template: Template) {
  return {
    id: template.id,
    title: template.title,
    agent_instructions: templateAgentInstructions(template.body),
  }
}

/** A search result: an excerpt, `GET /v1/notes/:id` gives the whole note. */
export function noteHitView(note: Note, tags: readonly string[]) {
  return {
    id: note.id,
    title: note.title,
    excerpt: noteExcerpt(note.body, localExcerptLength),
    status: note.status,
    notebook_id: note.notebook_id,
    tags: [...tags],
    revision: note.revision,
    updated_at: note.updated_at,
  }
}

/** A whole note; its `revision` is the `base_revision` of an update. */
export function noteView(note: Note, notebookName: string, tags: readonly string[]) {
  return {
    id: note.id,
    title: note.title,
    body: note.body,
    status: note.status,
    pinned: note.pinned,
    notebook: { id: note.notebook_id, name: notebookName },
    tags: [...tags],
    revision: note.revision,
    created_at: note.created_at,
    updated_at: note.updated_at,
    trashed_at: note.trashed_at,
  }
}

/** Short answer of a note write: enough to chain another call. */
export function noteWriteView(note: Note) {
  return {
    id: note.id,
    title: note.title,
    status: note.status,
    notebook_id: note.notebook_id,
    revision: note.revision,
    trashed: note.trashed_at !== null,
  }
}

/** An attachment's metadata (as `list_attachments`), never its upload state nor owner. */
export function attachmentView(attachment: Attachment) {
  return {
    id: attachment.id,
    note_id: attachment.note_id,
    filename: attachment.filename,
    mime_type: attachment.mime_type,
    size_bytes: attachment.size_bytes,
    sha256: attachment.sha256,
  }
}

/** An attachment with its file, base64-encoded (as `read_attachment`). */
export function attachmentFileView(attachment: Attachment, data: string) {
  return { ...attachmentView(attachment), data }
}
