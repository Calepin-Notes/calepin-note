import type { Readable } from 'node:stream'
import type { AccessToken } from '@adonisjs/auth/access_tokens'
import type {
  AccountExportManifest,
  AgentActivity as AgentActivityWire,
  Attachment as AttachmentWire,
  Note as NoteWire,
} from '@calepin/shared'
import type User from '#models/user'
import type Notebook from '#models/notebook'
import type Note from '#models/note'
import type Tag from '#models/tag'
import type NoteTag from '#models/note_tag'
import type Template from '#models/template'
import type AssistantPrompt from '#models/assistant_prompt'
import type Attachment from '#models/attachment'
import type NoteRevision from '#models/note_revision'
import type SharedNote from '#models/shared_note'
import type AgentActivity from '#models/agent_activity'

/**
 * Server-side types of the full account export (`GET /api/export`); the
 * format of `account.json` lives in `@calepin/shared`.
 */

/**
 * Every row of an account that goes into its export, read through the
 * owner scope. Soft-deleted rows are left out; the rest is filtered by
 * `exportedSnapshot` (trashed notes and what hangs off them).
 */
export interface AccountExportSource {
  user: User
  notebooks: Notebook[]
  notes: Note[]
  tags: Tag[]
  noteTags: NoteTag[]
  templates: Template[]
  assistantPrompts: AssistantPrompt[]
  attachments: Attachment[]
  revisions: NoteRevision[]
  sharedNotes: SharedNote[]
  accessTokens: AccessToken[]
  agentActivity: AgentActivity[]
}

/**
 * The account in wire shapes (`AccountExportTransformer`): `account.json`
 * before the archive paths and the export date are known.
 */
export interface AccountExportSnapshot extends Omit<
  AccountExportManifest,
  'format' | 'version' | 'exported_at' | 'notes' | 'attachments' | 'agent_activity'
> {
  notes: NoteWire[]
  attachments: AttachmentWire[]
  agent_activity: AgentActivityWire[]
}

/** One text entry of the archive (a note's `.md` file). */
export interface ArchiveTextFile {
  path: string
  content: string
  /** `updated_at` of the note. */
  mtime: string
}

/** The Markdown part of the archive and where each note went. */
export interface AccountArchivePlan {
  /** Folder paths, parents first, the `notes` folder included. */
  folders: string[]
  files: ArchiveTextFile[]
  /** Archive path of each exported note, by id. */
  notePaths: Map<string, string>
}

/** A ready-to-send export: the archive's name and its bytes as they are produced. */
export interface AccountArchive {
  fileName: string
  stream: Readable
}
