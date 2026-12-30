/**
 * Full account export (SPEC §8.8, §9 `GET /api/export`, GDPR portability):
 * a ZIP built by the server with the Markdown tree of the notes (the same
 * as the offline « Exporter tout », under `notes/`), the attachment files
 * (under `attachments/`) and `account.json`, described here. Never carries
 * a secret: no password hash, two-factor secret, recovery codes, token
 * hashes or session data.
 */
import type { AccessTokenSummary, AgentActivity } from './agents.js'
import type { AssistantAccountSettings } from './assistant_providers.js'
import type { Attachment } from './attachments.js'
import type { ThemeFamily } from './brand.js'
import type {
  AssistantPrompt,
  IsoDateTime,
  Locale,
  Note,
  NoteTag,
  Notebook,
  Plan,
  Tag,
  Template,
  Uuid,
} from './entities.js'
import type { SharedNote } from './shares.js'
import type { NoteRevision } from './sync.js'

/** Identifies the format of `account.json`; `version` grows on a breaking change. */
export const accountExportFormat = { name: 'calepin-account-export', version: 1 } as const

/** Profile of the account, without any secret. */
export interface AccountExportProfile {
  id: Uuid
  email: string
  email_verified_at: IsoDateTime | null
  locale: Locale
  time_zone: string
  theme: ThemeFamily | null
  plan: Plan
  two_factor_enabled: boolean
  onboarding_completed_at: IsoDateTime | null
  last_seen_version: string | null
  mcp_enabled: boolean
  /** Provider, models and custom address of the AI assistant; its keys never reach the server. */
  assistant_settings: AssistantAccountSettings | null
  created_at: IsoDateTime
}

/** A note of the Markdown tree: its metadata (the body is in its file) and its path in the archive. */
export interface AccountExportNote extends Omit<Note, 'body'> {
  path: string
}

/** An attachment and the path of its file in the archive; `null` when the file was lost on disk. */
export interface AccountExportAttachment extends Attachment {
  path: string | null
}

/** An MCP token: name and dates only (never its secret nor its hash). */
export type AccountExportToken = Omit<AccessTokenSummary, 'id'>

/** Contents of `account.json`. */
export interface AccountExportManifest {
  format: typeof accountExportFormat.name
  version: typeof accountExportFormat.version
  exported_at: IsoDateTime
  profile: AccountExportProfile
  notebooks: Notebook[]
  notes: AccountExportNote[]
  tags: Tag[]
  note_tags: NoteTag[]
  templates: Template[]
  /** The user's own prompts for the AI assistant. */
  assistant_prompts: AssistantPrompt[]
  attachments: AccountExportAttachment[]
  /** History of the exported notes, oldest first per note. */
  revisions: NoteRevision[]
  /** Public links, revoked ones included. */
  shared_links: SharedNote[]
  access_tokens: AccountExportToken[]
  agent_activity: AgentActivity[]
}
